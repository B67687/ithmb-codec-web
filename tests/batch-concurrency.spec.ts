import { expect, test } from "@playwright/test";
import { fixture, openDecoder, settled } from "./helpers/decoder.js";

test("two batches dropped back to back are serialized, not lost", async ({ page }) => {
  await openDecoder(page, 390);
  const one = fixture("test1.ithmb");
  const two = fixture("test2.ithmb");
  const three = fixture("test3.ithmb");

  await page.setInputFiles("#fileInput", [one, two]);
  // Do not wait for the first batch; deliver the second immediately.
  await page.setInputFiles("#fileInput", three);
  await settled(page);

  await expect(page.locator(".file-card")).toHaveCount(3);
  const names = await page.locator(".file-card .name").allTextContents();
  expect(new Set(names).size).toBe(3);
});
