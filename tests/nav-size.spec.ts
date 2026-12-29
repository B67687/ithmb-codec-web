import { expect, test } from "@playwright/test";

const CASES = [
  { width: 390, height: 48, brand: 15, link: null },
  { width: 768, height: 48, brand: 15, link: null },
  { width: 1024, height: 52, brand: 16, link: 13.5 },
  { width: 1440, height: 56, brand: 17, link: 14 },
];

for (const c of CASES) {
  test(`top nav scales at ${c.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: c.width, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const nav = await page.evaluate(() => {
      const bar = document.querySelector(".top-nav") as HTMLElement;
      const brand = document.querySelector(".top-nav__brand") as HTMLElement;
      const link = document.querySelector(".top-nav-link") as HTMLElement;
      return {
        height: Math.round(bar.getBoundingClientRect().height),
        brand: Number.parseFloat(getComputedStyle(brand).fontSize),
        link:
          link && link.offsetParent !== null
            ? Number.parseFloat(getComputedStyle(link).fontSize)
            : null,
      };
    });

    expect(nav.height).toBe(c.height);
    expect(nav.brand).toBe(c.brand);
    if (c.link === null) expect(nav.link).toBeNull();
    else expect(nav.link).toBe(c.link);
  });
}
