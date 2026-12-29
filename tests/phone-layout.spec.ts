import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { waitDecodeSettled } from "./helpers";

const FIXTURES = path.resolve(__dirname, "fixtures");
const FILES = Array.from({ length: 6 }, (_, i) => path.join(FIXTURES, `test${i + 1}.ithmb`));

async function loadBatch(page: Page): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.locator("#dropzone").click();
  await (await chooser).setFiles(FILES);
  await waitDecodeSettled(page, FILES.length);
}

// Phones: the card action row stays one line and its label sits dead centre,
// and a filmstrip thumbnail fills its tile instead of hugging the left edge.
// Both regressed once (::after label + a stale 48px canvas rule with !important).
for (const width of [390, 360]) {
  test.describe(`phone layout at ${width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/ithmb-decoder/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#dropzone");
    });

    test("save button label is centred", async ({ page }) => {
      await loadBatch(page);

      const button = page.locator("#file-list .file-card [data-save]").first();
      const label = button.locator(".btn-label--short");
      await expect(label).toBeVisible();

      const b = await button.boundingBox();
      const l = await label.boundingBox();
      expect(b).not.toBeNull();
      expect(l).not.toBeNull();
      const buttonCentre = b!.x + b!.width / 2;
      const labelCentre = l!.x + l!.width / 2;
      expect(Math.abs(labelCentre - buttonCentre)).toBeLessThan(1.5);
    });

    test("save and format controls share one row", async ({ page }) => {
      await loadBatch(page);

      const actions = page.locator("#file-list .file-card .actions").first();
      const fill = async (selector: string) => {
        const box = await actions.locator(selector).boundingBox();
        expect(box).not.toBeNull();
        return box!;
      };
      const button = await fill("[data-save]");
      const select = await fill("select.fmt-select");
      expect(Math.abs(button.y + button.height / 2 - (select.y + select.height / 2))).toBeLessThan(
        2,
      );
    });

    test("filmstrip thumbnail fills its tile", async ({ page }) => {
      await loadBatch(page);

      const thumb = page.locator("#viewer-filmstrip .filmstrip-thumb").first();
      const canvas = thumb.locator("canvas");
      await expect(canvas).toBeVisible();

      const t = await thumb.boundingBox();
      const c = await canvas.boundingBox();
      expect(t).not.toBeNull();
      expect(c).not.toBeNull();
      expect(Math.abs(c!.width - t!.width)).toBeLessThan(1);
      expect(Math.abs(c!.height - t!.height)).toBeLessThan(1);
    });
  });
}
