import { expect, test } from "@playwright/test";
import { openDecoder } from "./helpers/decoder.js";

test("back-to-top is one 44px control and the old down arrow is gone", async ({ page }) => {
  await openDecoder(page, 390);
  await page.setInputFiles(
    "#fileInput",
    (await import("node:path")).join(__dirname, "fixtures", "test1.ithmb"),
  );
  await page.waitForFunction(() => document.body.dataset.decodePhase === "settled", null, {
    timeout: 30000,
  });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const button = page.locator("#backToTop button");
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator("#backToPosition")).toHaveCount(0);
  await button.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
