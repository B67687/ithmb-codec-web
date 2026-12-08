import { expect, test } from "@playwright/test";
import { fixture, openDecoder } from "./helpers/decoder.js";

test("batch toast is compact, floating and animated", async ({ page }) => {
  await openDecoder(page, 390, 844);
  await page.setInputFiles("#fileInput", fixture("test1.ithmb"));
  await page.waitForTimeout(700);
  await page.setInputFiles("#fileInput", [fixture("test2.ithmb"), fixture("test2.ithmb")]);
  const notice = page.locator("#batchNotice");
  await expect(notice).toBeVisible();
  const style = await notice.evaluate((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      position: s.position,
      transition: s.transitionDuration,
      width: Math.round(r.width),
      height: Math.round(r.height),
      top: Math.round(r.top),
    };
  });
  expect(style.position).toBe("fixed");
  expect(style.transition).not.toBe("0s");
  expect(style.width).toBeLessThanOrEqual(380);
  expect(style.height).toBeLessThanOrEqual(90);
  expect(style.top).toBeGreaterThan(40);
});

test("failure card is roomy, themed and free of arrow overlap on mobile", async ({ page }) => {
  await openDecoder(page, 390);
  await page.setInputFiles("#fileInput", {
    name: "bad.ithmb",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(64, 0xff),
  });
  const band = page.locator(".failure-info--band").first();
  await expect(band).toBeVisible();
  const box = await band.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.width).toBeGreaterThanOrEqual(330);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  await expect(page.locator(".big-stage__arrow:visible")).toHaveCount(0);
  const title = page.locator(".failure-info--band .failure-info__title").first();
  await expect(title).toHaveCSS("font-size", "18px");
  const candidate = page.locator(".failure-info--band .failure-info__candidates").first();
  await expect(candidate).toBeVisible();
  const candidateBox = await candidate.boundingBox();
  expect(candidateBox).not.toBeNull();
  if (candidateBox) expect(candidateBox.height).toBeGreaterThanOrEqual(34);
});

test("viewer scales a small image to the stage instead of leaving a pill", async ({ page }) => {
  await openDecoder(page, 390);
  await page.setInputFiles("#fileInput", fixture("test1.ithmb"));
  const canvas = page.locator("#viewer-stage canvas").first();
  await expect(canvas).toBeVisible();
  await expect
    .poll(async () => (await canvas.boundingBox())?.width ?? 0, { timeout: 5_000 })
    .toBeGreaterThan(300);
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.height).toBeGreaterThan(150);
    expect(box.width / box.height).toBeCloseTo(42 / 30, 1);
  }
});

test("damaged files with enough bytes still offer candidate previews", async ({ page }) => {
  await openDecoder(page, 390);
  await page.setInputFiles("#fileInput", fixture("truncated.ithmb"));
  await expect(page.locator("[data-candidate-decode]").first()).toBeVisible();
});

test("large results batch has a fade cue that scrolls the grid", async ({ page }) => {
  await openDecoder(page, 390);
  const buffer = (await import("node:fs")).readFileSync(fixture("test1.ithmb"));
  const files = Array.from({ length: 40 }, (_, i) => ({
    name: `grid-${i + 1}.ithmb`,
    mimeType: "application/octet-stream",
    buffer,
  }));
  await page.setInputFiles("#fileInput", files);
  await expect(page.locator(".file-card")).toHaveCount(40);
  const cue = page.locator("#resultsMoreCue");
  const range = page.locator("#resultsRange");
  await expect(page.locator(".results-footer")).toBeVisible();
  await expect(cue).toBeVisible();
  await expect(range).toContainText(/Showing|正在显示/);
  const initialLabel = (await range.innerText()).trim();
  const before = await page.locator("#file-list").evaluate((el) => el.scrollTop);
  await cue.click();
  await expect
    .poll(() => page.locator("#file-list").evaluate((el) => el.scrollTop))
    .toBeGreaterThan(before);
  await expect.poll(async () => (await range.innerText()).trim()).not.toBe(initialLabel);
  await page.locator("#file-list").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(cue).toBeDisabled();
  await expect(page.locator(".results-footer")).toBeVisible();
});
