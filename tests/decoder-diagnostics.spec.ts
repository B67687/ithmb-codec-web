import { expect, test } from "@playwright/test";

test("failure card copies diagnostics without filename or file content", async ({
  page,
  context,
}) => {
  test.skip(
    test.info().project.name !== "chromium",
    "Playwright clipboard permissions are only implemented for Chromium",
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ithmb-decoder/", { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (window as unknown as { IthmbDecoderReady?: boolean }).IthmbDecoderReady === true,
    null,
    { timeout: 30_000 },
  );

  await page.setInputFiles("#fileInput", {
    name: "private-family-photo.ithmb",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(64, 0xff),
  });
  await page.waitForFunction(() => document.body.dataset.decodePhase === "settled", null, {
    timeout: 30_000,
  });

  const copy = page.locator(".failure-info__copy").first();
  await expect(copy).toBeVisible();
  await copy.click();
  await expect(copy).toHaveText(/Copied|已复制/);

  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("ITHMB Decoder decode diagnostics");
  expect(text).toContain("prefix:");
  expect(text).toContain("file size:");
  expect(text).toContain("mode:");
  expect(text).toContain("viewport:");
  expect(text).not.toContain("private-family-photo.ithmb");
  expect(text).not.toContain("private-family-photo");
});
