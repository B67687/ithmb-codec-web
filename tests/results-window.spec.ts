import { expect, test } from "@playwright/test";
import { fixture, openDecoder } from "./helpers/decoder.js";

async function load(page: import("@playwright/test").Page, count: number) {
  const buffer = (await import("node:fs")).readFileSync(fixture("test1.ithmb"));
  await page.setInputFiles(
    "#fileInput",
    Array.from({ length: count }, (_, i) => ({
      name: `window-${i + 1}.ithmb`,
      mimeType: "application/octet-stream",
      buffer,
    })),
  );
  await expect(page.locator(".file-card")).toHaveCount(count);
}

test("30 cards flow with the page; 31 cards get the bounded window", async ({ page }) => {
  await openDecoder(page, 390);
  await load(page, 30);
  const atLimit = await page.evaluate(() => {
    const list = document.getElementById("file-list")!;
    return {
      many: document.body.classList.contains("results-many"),
      overflow: getComputedStyle(list).overflowY,
      innerScrolls: list.scrollHeight > list.clientHeight,
      footerHidden: document.querySelector<HTMLElement>(".results-footer")?.hidden,
      cueHidden: document.getElementById("resultsMoreCue")?.hidden,
    };
  });
  expect(atLimit.many).toBe(false);
  expect(atLimit.overflow).toBe("visible");
  expect(atLimit.innerScrolls).toBe(false);
  expect(atLimit.footerHidden).toBe(true);
  expect(atLimit.cueHidden).toBe(true);

  await page.goto("/ithmb-decoder/", { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (window as unknown as { IthmbDecoderReady?: boolean }).IthmbDecoderReady === true,
    null,
    { timeout: 30_000 },
  );
  await load(page, 31);
  const overLimit = await page.evaluate(() => {
    const list = document.getElementById("file-list")!;
    return {
      many: document.body.classList.contains("results-many"),
      overflow: getComputedStyle(list).overflowY,
      innerScrolls: list.scrollHeight > list.clientHeight,
      footerHidden: document.querySelector<HTMLElement>(".results-footer")?.hidden,
      cueHidden: document.getElementById("resultsMoreCue")?.hidden,
    };
  });
  expect(overLimit.many).toBe(true);
  expect(overLimit.overflow).toBe("auto");
  expect(overLimit.innerScrolls).toBe(true);
  expect(overLimit.footerHidden).toBe(false);
  expect(overLimit.cueHidden).toBe(false);
});

test("reduced motion disables the results ambient transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDecoder(page, 390);
  await load(page, 31);
  await expect(page.locator(".results-block")).toHaveCSS("--ambient-1", "rgba(0, 0, 0, 0)");
  const transition = await page.evaluate(() => {
    const el = document.querySelector(".results-block")!;
    return getComputedStyle(el, "::before").transitionDuration;
  });
  expect(transition).toBe("0s");
});
