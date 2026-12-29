import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const FIXTURES = path.resolve(__dirname, "fixtures");

test("a file dropped before app.js loads is caught, not opened by the browser", async ({
  page,
}) => {
  const bytes = readFileSync(path.join(FIXTURES, "test1.ithmb"));

  // Hold the module graph back so the drop lands in the pre-handler window
  // that a cold cache after a deploy opens.
  await page.route("**/ithmb-decoder/app.js*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });

  await page.goto("/ithmb-decoder/", { waitUntil: "commit" });
  await page.waitForFunction(() => !!document.body);

  const result = await page.evaluate((b64) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const file = new File([arr], "guard-test.ithmb", {
      type: "application/octet-stream",
    });
    const dt = new DataTransfer();
    dt.items.add(file);
    const over = document.dispatchEvent(
      new DragEvent("dragover", { dataTransfer: dt, cancelable: true, bubbles: true }),
    );
    const drop = document.dispatchEvent(
      new DragEvent("drop", { dataTransfer: dt, cancelable: true, bubbles: true }),
    );
    return {
      overPrevented: !over,
      dropPrevented: !drop,
      stashed: !!(window as unknown as { __ithmbPendingDrop?: unknown }).__ithmbPendingDrop,
    };
  }, bytes.toString("base64"));

  expect(result.overPrevented).toBe(true);
  expect(result.dropPrevented).toBe(true);
  expect(result.stashed).toBe(true);

  // app.js boots late, finds the stash and decodes it.
  await expect(page.locator(".file-card")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(".file-card .status")).toContainText(/Decoded/i);
});
