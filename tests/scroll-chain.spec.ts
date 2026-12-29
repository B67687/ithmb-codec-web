import { expect, test } from "@playwright/test";
import { fixture, openDecoder } from "./helpers/decoder.js";

test("results scroller opts into native scroll chaining", async ({ page }) => {
  await openDecoder(page, 390);
  const buffer = (await import("node:fs")).readFileSync(fixture("test1.ithmb"));
  await page.setInputFiles(
    "#fileInput",
    Array.from({ length: 20 }, (_, i) => ({
      name: `chain-css-${i + 1}.ithmb`,
      mimeType: "application/octet-stream",
      buffer,
    })),
  );
  await expect(page.locator(".file-card")).toHaveCount(20);
  await expect(page.locator("#file-list")).toHaveCSS("overscroll-behavior", "auto");
});

test("results scroller hands off to the page at both boundaries", async ({ page }) => {
  test.skip(
    test.info().project.name !== "chromium",
    "Headless Firefox/WebKit wheel delivery does not exercise native chaining",
  );
  await openDecoder(page, 1440);
  const buffer = (await import("node:fs")).readFileSync(fixture("test1.ithmb"));
  await page.setInputFiles(
    "#fileInput",
    Array.from({ length: 20 }, (_, i) => ({
      name: `chain-${i + 1}.ithmb`,
      mimeType: "application/octet-stream",
      buffer,
    })),
  );
  await expect(page.locator(".file-card")).toHaveCount(20);
  const list = page.locator("#file-list");
  const box = await list.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

  // Page starts at the top; put the inner scroller at its end.
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const pageBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(250);
  const pageAfter = await page.evaluate(() => window.scrollY);
  expect(pageAfter).toBeGreaterThan(pageBefore);

  // Reverse: page is scrolled, inner scroller at the top, wheel up chains out.
  await page.evaluate(() => window.scrollTo(0, 500));
  await list.evaluate((el) => {
    el.scrollTop = 0;
  });
  const reverseBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(250);
  const reverseAfter = await page.evaluate(() => window.scrollY);
  expect(reverseAfter).toBeLessThan(reverseBefore);
});
