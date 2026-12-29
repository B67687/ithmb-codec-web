import { expect, test } from "@playwright/test";

// Viewport clearance gate: every shipped page must render without horizontal
// overflow at desktop and phone widths. This is not a screenshot test; it is a
// cheap every-push guard that the layout still fits the viewport.
const PAGES = [
  "/",
  "/zh/",
  "/ithmb-decoder/",
  "/zh/ithmb-decoder/",
  "/guide/how-to-open-ithmb-files",
  "/zh/guide/how-to-open-ithmb-files",
  "/privacy/",
  "/zh/privacy/",
  "/third-party-notices",
  "/zh/third-party-notices",
  "/404.html",
  "/zh/404.html",
];
const WIDTHS = [1440, 390, 320];

for (const width of WIDTHS) {
  test(`no horizontal overflow at ${width}px on any page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    for (const url of PAGES) {
      await page.goto(url, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);

      const layout = await page.evaluate(() => {
        const header = document.querySelector("header, .top-nav");
        const main = document.querySelector("main");
        const footer = document.querySelector("footer");
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          header: !!header && getComputedStyle(header).display !== "none",
          main: !!main && getComputedStyle(main).display !== "none",
          footer: !!footer && getComputedStyle(footer).display !== "none",
        };
      });

      expect(layout.scrollWidth, `${url}: horizontal overflow at ${width}px`).toBeLessThanOrEqual(
        layout.innerWidth + 1,
      );
      expect(layout.header, `${url}: header`).toBe(true);
      expect(layout.main, `${url}: main`).toBe(true);
      expect(layout.footer, `${url}: footer`).toBe(true);
    }
  });
}
