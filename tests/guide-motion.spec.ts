import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`guide sections reveal on scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/guide/how-to-open-ithmb-files.html", { waitUntil: "networkidle" });

    const target = page.locator(".guide-section.rv").last();
    await expect(target).toHaveCount(1);
    const before = await target.getAttribute("class");
    expect(before).not.toContain("rv-in");

    await target.scrollIntoViewIfNeeded();
    await expect.poll(() => target.getAttribute("class"), { timeout: 5_000 }).toContain("rv-in");
  });
}

test("reduced motion keeps guide sections visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/guide/how-to-open-ithmb-files.html", { waitUntil: "networkidle" });
  const first = page.locator(".guide-section.rv").last();
  await expect(first).toHaveCSS("opacity", "1");
  await expect(first).toHaveCSS("transform", "none");
});

test("guide reveals late, not at the viewport edge", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/guide/how-to-open-ithmb-files.html", { waitUntil: "networkidle" });
  const target = page.locator(".guide-section.rv").last();
  const top = await target.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

  await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, top - 900 * 0.75));
  await page.waitForTimeout(150);
  await expect(target).not.toHaveClass(/rv-in/);

  await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, top - 900 * 0.6));
  await expect.poll(() => target.getAttribute("class"), { timeout: 5_000 }).toContain("rv-in");
});
