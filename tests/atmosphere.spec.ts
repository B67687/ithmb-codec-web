import { expect, test } from "@playwright/test";

// The atmosphere is a fixed layer behind every page, not a finite hero wash.
// This gate catches the old failure mode where the background ended at a
// section boundary and showed an edge on scroll/overscroll.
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
];

for (const width of [1440, 390]) {
  test(`atmosphere covers the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    for (const url of PAGES) {
      await page.goto(url, { waitUntil: "networkidle" });

      const atTop = await page.evaluate(() => {
        const html = getComputedStyle(document.documentElement);
        const body = getComputedStyle(document.body);
        const before = getComputedStyle(document.body, "::before");
        const rect = document.body.getBoundingClientRect();
        return {
          htmlBg: html.backgroundColor,
          bodyBg: body.backgroundColor,
          position: before.position,
          top: before.top,
          height: before.height,
          backgroundImage: before.backgroundImage,
          glow: body.getPropertyValue("--page-glow").trim(),
          scrollHeight: document.documentElement.scrollHeight,
          bodyHeight: rect.height,
        };
      });

      expect(atTop.htmlBg, `${url}: html fallback`).not.toBe("rgba(0, 0, 0, 0)");
      expect(atTop.bodyBg, `${url}: body must not paint over the layer`).toBe("rgba(0, 0, 0, 0)");
      expect(atTop.position, `${url}: fixed layer`).toBe("fixed");
      expect(atTop.top, `${url}: layer starts at viewport top`).toBe("0px");
      expect(atTop.height, `${url}: layer covers viewport height`).toBe("900px");
      expect(atTop.backgroundImage, `${url}: atmosphere gradient`).toContain("radial-gradient");
      expect(atTop.glow, `${url}: page accent`).not.toBe("");

      // Scroll to the bottom: a fixed layer must still cover the viewport.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const atBottom = await page.evaluate(() => {
        const before = getComputedStyle(document.body, "::before");
        return { position: before.position, top: before.top, height: before.height };
      });
      expect(atBottom, `${url}: layer after scroll`).toEqual({
        position: "fixed",
        top: "0px",
        height: "900px",
      });
    }
  });
}
