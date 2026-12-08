import path from "node:path";
import { expect, test } from "@playwright/test";
import { waitDecodeSettled } from "./helpers";

const FIX = path.join(__dirname, "fixtures");
const FILES = [
  "test1.ithmb",
  "test2.ithmb",
  "test3.ithmb",
  "test4.ithmb",
  "test5.ithmb",
  "test6.ithmb",
  "test7.ithmb",
  "test8.ithmb",
].map((f) => path.join(FIX, f));

for (const width of [390, 320]) {
  test(`mobile filmstrip starts on the results gutter at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/ithmb-decoder/");
    await page.waitForFunction(
      () => (window as unknown as { IthmbDecoderReady?: boolean }).IthmbDecoderReady === true,
      null,
      { timeout: 30_000 },
    );
    await page.locator("#fileInput").setInputFiles(FILES);
    await waitDecodeSettled(page, FILES.length);

    const geometry = await page.evaluate(() => {
      const results = document.querySelector(".results-block");
      const thumb = document.querySelector(".filmstrip-thumb");
      const strip = document.querySelector("#viewer-filmstrip");
      if (!results || !thumb || !strip) return null;
      const rr = results.getBoundingClientRect();
      const tr = thumb.getBoundingClientRect();
      const sr = strip.getBoundingClientRect();
      const pad = Number.parseFloat(getComputedStyle(results).paddingLeft);
      return {
        expectedLeft: rr.left + pad,
        thumbLeft: tr.left,
        thumbRight: tr.right,
        stripLeft: sr.left,
        stripRight: sr.right,
      };
    });

    expect(geometry, "filmstrip geometry").not.toBeNull();
    if (!geometry) return;
    // The rail may be a little wider than the content column, but the first
    // thumbnail must start on the same gutter as the results, not at the edge.
    expect(Math.abs(geometry.thumbLeft - geometry.expectedLeft)).toBeLessThanOrEqual(2);
    expect(geometry.thumbLeft).toBeGreaterThanOrEqual(12);
    expect(geometry.thumbLeft).toBeGreaterThan(geometry.stripLeft + 8);
    expect(geometry.thumbRight).toBeLessThan(geometry.stripRight);
  });
}
