import path from "node:path";
import type { Page } from "@playwright/test";

/** Absolute path to a decoder fixture. */
export function fixture(name: string): string {
  return path.join(__dirname, "..", "fixtures", name);
}

/** Open the decoder and wait for WASM readiness. */
export async function openDecoder(page: Page, width?: number, height = 900): Promise<void> {
  if (width) await page.setViewportSize({ width, height });
  await page.goto("/ithmb-decoder/", { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (window as unknown as { IthmbDecoderReady?: boolean }).IthmbDecoderReady === true,
    null,
    { timeout: 30_000 },
  );
}

/** Wait for the current file batch to settle. */
export async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => document.body.dataset.decodePhase === "settled", null, {
    timeout: 30_000,
  });
}
