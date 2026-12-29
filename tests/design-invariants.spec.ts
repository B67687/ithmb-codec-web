import { expect, test } from "@playwright/test";

// Design invariants that are easy to break while editing copy or layout.
// Each entry is a rule we have actually regressed at least once.
for (const width of [1440, 390]) {
  test(`privacy hero stays centred at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    for (const url of ["/privacy/", "/zh/privacy/"]) {
      await page.goto(url, { waitUntil: "networkidle" });

      const row = await page.evaluate(() => {
        const hero = document.querySelector(".privacy-hero") as HTMLElement;
        const title = document.querySelector(".privacy-title") as HTMLElement;
        const deck = document.querySelector(".privacy-deck") as HTMLElement;
        const updated = document.querySelector(".privacy-updated") as HTMLElement;
        const centre = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.left + r.width / 2;
        };
        return {
          heroCentre: centre(hero),
          titleCentre: centre(title),
          deckCentre: centre(deck),
          updatedCentre: centre(updated),
          titleAlign: getComputedStyle(title).textAlign,
          deckAlign: getComputedStyle(deck).textAlign,
          deckJustify: getComputedStyle(deck).justifyContent,
        };
      });

      expect(Math.abs(row.titleCentre - row.heroCentre), `${url}: title`).toBeLessThanOrEqual(1);
      expect(Math.abs(row.deckCentre - row.heroCentre), `${url}: deck`).toBeLessThanOrEqual(1);
      expect(Math.abs(row.updatedCentre - row.heroCentre), `${url}: date`).toBeLessThanOrEqual(1);
      expect(row.titleAlign, `${url}: title text-align`).toBe("center");
      expect(row.deckAlign, `${url}: deck text-align`).toBe("center");
      if (row.deckJustify !== "normal") {
        expect(row.deckJustify, `${url}: clause alignment`).toBe("center");
      }
    }
  });
}

const HEROES = [
  { url: "/", selector: ".home-hero" },
  { url: "/zh/", selector: ".home-hero" },
  { url: "/ithmb-decoder/", selector: ".decoder-hero" },
  { url: "/zh/ithmb-decoder/", selector: ".decoder-hero" },
  { url: "/privacy/", selector: ".privacy-hero" },
  { url: "/zh/privacy/", selector: ".privacy-hero" },
  { url: "/404.html", selector: ".error-section" },
  { url: "/zh/404.html", selector: ".error-section" },
];

for (const width of [1440, 390]) {
  test(`centred hero contract at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const { url, selector } of HEROES) {
      await page.goto(url, { waitUntil: "networkidle" });
      const align = await page.evaluate(
        (sel) => getComputedStyle(document.querySelector(sel) as Element).textAlign,
        selector,
      );
      expect(align, `${url} ${selector}`).toBe("center");
    }
  });
}

for (const [width, min] of [
  [390, 330],
  [1440, 550],
] as const) {
  test(`failure card keeps an editorial width at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ithmb-decoder/", { waitUntil: "networkidle" });
    await page.waitForFunction(
      () => (window as unknown as { IthmbDecoderReady?: boolean }).IthmbDecoderReady === true,
      null,
      { timeout: 30_000 },
    );
    await page.setInputFiles("#fileInput", {
      name: "bad.ithmb",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(64, 0xff),
    });
    const band = page.locator(".failure-info--band").first();
    await expect(band).toBeVisible();
    const box = await band.boundingBox();
    expect(box).not.toBeNull();
    if (box) expect(box.width).toBeGreaterThanOrEqual(min);
  });
}
