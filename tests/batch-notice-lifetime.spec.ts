import { expect, test } from "@playwright/test";
import { fixture, openDecoder, settled } from "./helpers/decoder.js";

test("batch summary floats, auto-dismisses, and keeps layout stable", async ({ page }) => {
  test.slow();
  await openDecoder(page, 390, 844);

  const first = fixture("test1.ithmb");
  const second = fixture("test2.ithmb");

  // Settle one file first, so the notice's own layout impact is measurable.
  await page.setInputFiles("#fileInput", first);
  await settled(page);
  const before = await page.evaluate(() => {
    const stage = document.querySelector(".big-stage")!;
    return {
      top: Math.round(stage.getBoundingClientRect().top),
      height: document.documentElement.scrollHeight,
    };
  });

  // One accepted + duplicates triggers the summary.
  await page.setInputFiles("#fileInput", [second, second]);
  const notice = page.locator("#batchNotice");
  await expect(notice).toBeVisible();
  const during = await page.evaluate(() => {
    const stage = document.querySelector(".big-stage")!;
    const n = document.getElementById("batchNotice")!;
    return {
      top: Math.round(stage.getBoundingClientRect().top),
      height: document.documentElement.scrollHeight,
      position: getComputedStyle(n).position,
    };
  });
  expect(during.position).toBe("fixed");
  expect(during.top).toBe(before.top);
  expect(during.height).toBe(before.height);

  // Five seconds plus the exit animation.
  await expect(notice).toBeHidden({ timeout: 7_000 });

  // Manual dismiss still works immediately.
  await page.setInputFiles("#fileInput", [first, first]);
  await expect(notice).toBeVisible();
  await notice.locator("[data-dismiss-batch]").click();
  await expect(notice).toBeHidden();
});
