import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { fixture, openDecoder, settled } from "./helpers/decoder.js";

test("unknown raw payload offers previews and exports only after a choice", async ({ page }) => {
  const raw = fs.readFileSync(fixture("test1.ithmb")).subarray(4);
  await openDecoder(page, 390);

  await page.setInputFiles("#fileInput", {
    name: "raw.ithmb",
    mimeType: "application/octet-stream",
    buffer: raw,
  });
  await settled(page);

  await page.locator("[data-candidate-decode]").first().click();
  const dialog = page.locator("dialog.candidate-dialog");
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    const viewport = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(2);
  }
  await expect(dialog.locator(".candidate-note")).toContainText(/Unverified|未经校验/);
  const options = dialog.locator(".candidate-option");
  await expect(options.first()).toBeVisible();
  await expect(dialog.locator(".candidate-save")).toBeDisabled();

  await options.first().click();
  await expect(dialog.locator(".candidate-save")).toBeEnabled();

  const download = page.waitForEvent("download");
  await dialog.locator(".candidate-save").click();
  await expect(await download).toBeTruthy();
});
