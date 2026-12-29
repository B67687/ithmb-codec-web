import { expect, test } from "@playwright/test";
import { fixture, openDecoder, settled } from "./helpers/decoder.js";

for (const width of [1440, 390]) {
  test(`decoded images lead the grid and viewer at ${width}px`, async ({ page }) => {
    await openDecoder(page, width);
    await page.setInputFiles("#fileInput", [
      fixture("garbage.ithmb"),
      fixture("test1.ithmb"),
      fixture("truncated.ithmb"),
    ]);
    await settled(page);

    const names = await page.locator(".file-card .name").allTextContents();
    expect(names).toEqual(["test1.ithmb", "garbage.ithmb", "truncated.ithmb"]);

    const failed = await page
      .locator(".file-card")
      .evaluateAll((cards) =>
        cards.map(
          (card) => card.classList.contains("is-failure") || card.classList.contains("is-error"),
        ),
      );
    expect(failed).toEqual([false, true, true]);

    // The viewer opens on the first success, not the first input file.
    await expect(page.locator("#vhFile")).toHaveText("test1.ithmb");
    await expect(page.locator("#viewerPos")).toHaveText("1 / 3");

    // Filmstrip and grid share the same order.
    const tabStops = await page
      .locator(".file-card")
      .evaluateAll((cards) => cards.map((card) => (card as HTMLElement).tabIndex));
    expect(tabStops.filter((value) => value === 0)).toHaveLength(1);
    const focusedCardId = await page.evaluate(
      () => document.activeElement?.closest?.(".file-card")?.getAttribute("data-card-id") ?? null,
    );
    if (focusedCardId) {
      const focusedIndex = await page.evaluate(
        (id) =>
          [...document.querySelectorAll(".file-card")].findIndex(
            (c) => c.getAttribute("data-card-id") === id,
          ),
        focusedCardId,
      );
      expect(tabStops[focusedIndex]).toBe(0);
    } else {
      expect(tabStops[0]).toBe(0);
    }

    const firstCardId = await page.locator(".file-card").first().getAttribute("data-card-id");
    await expect(page.locator(".filmstrip-thumb").first()).toHaveAttribute(
      "data-filmstrip-card",
      firstCardId!,
    );
  });
}

test("a new batch resets the inner results scroll to the top", async ({ page }) => {
  await openDecoder(page, 390);
  const buffer = (await import("node:fs")).readFileSync(fixture("test1.ithmb"));
  await page.setInputFiles(
    "#fileInput",
    Array.from({ length: 40 }, (_, i) => ({
      name: `reset-${i + 1}.ithmb`,
      mimeType: "application/octet-stream",
      buffer,
    })),
  );
  await settled(page);
  const list = page.locator("#file-list");
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 500));
  await page.setInputFiles("#fileInput", {
    name: "reset-new.ithmb",
    mimeType: "application/octet-stream",
    buffer,
  });
  await settled(page);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("focus survives the success-first reorder", async ({ page }) => {
  await openDecoder(page, 1440);
  const buffer = (await import("node:fs")).readFileSync(fixture("garbage.ithmb"));
  await page.setInputFiles("#fileInput", [
    { name: "focus-a.ithmb", mimeType: "application/octet-stream", buffer },
    { name: "focus-b.ithmb", mimeType: "application/octet-stream", buffer: Buffer.alloc(0) },
  ]);
  await settled(page);
  const first = page.locator(".file-card").first();
  await first.focus();
  const id = await first.getAttribute("data-card-id");
  await page.setInputFiles("#fileInput", {
    name: "focus-success.ithmb",
    mimeType: "application/octet-stream",
    buffer: (await import("node:fs")).readFileSync(fixture("test1.ithmb")),
  });
  await settled(page);
  const activeId = await page.evaluate(
    () => document.activeElement?.closest?.(".file-card")?.getAttribute("data-card-id") ?? null,
  );
  expect(activeId).toBe(id);
});

test("filmstrip matches the full grid order after a reorder", async ({ page }) => {
  await openDecoder(page, 1440);
  const fs = await import("node:fs");
  const fail = fs.readFileSync(fixture("garbage.ithmb"));
  const good = fs.readFileSync(fixture("test1.ithmb"));
  const files = (names: string[]) =>
    names.map((name) => ({ name, mimeType: "application/octet-stream", buffer: good }));
  const failures = (names: string[]) =>
    names.map((name) => ({ name, mimeType: "application/octet-stream", buffer: fail }));

  await page.setInputFiles("#fileInput", failures(["order-a.ithmb", "order-b.ithmb"]));
  await settled(page);
  // A second batch brings a success, so the success-first reorder runs again.
  await page.setInputFiles("#fileInput", [
    ...files(["order-c.ithmb"]),
    ...failures(["order-d.ithmb"]),
  ]);
  await settled(page);

  const state = await page.evaluate(() => ({
    grid: [...document.querySelectorAll<HTMLElement>(".file-card")].map(
      (card) => card.dataset.cardId,
    ),
    gridNames: [...document.querySelectorAll(".file-card .name")].map((el) => el.textContent),
    strip: [...document.querySelectorAll<HTMLElement>(".filmstrip-thumb")].map(
      (thumb) => thumb.dataset.filmstripCard,
    ),
    active: [...document.querySelectorAll<HTMLElement>(".filmstrip-thumb.active")].map(
      (thumb) => thumb.dataset.filmstripCard,
    ),
    viewerName: document.getElementById("vhFile")?.textContent ?? "",
    pos: document.getElementById("viewerPos")?.textContent ?? "",
  }));

  expect(state.gridNames).toEqual([
    "order-c.ithmb",
    "order-a.ithmb",
    "order-b.ithmb",
    "order-d.ithmb",
  ]);
  // Every surface agrees on the whole order, not just the first entry.
  expect(state.strip).toEqual(state.grid);
  expect(state.active).toEqual([state.grid[0]]);
  expect(state.viewerName).toBe("order-c.ithmb");
  expect(state.pos).toBe("1 / 4");

  // A thumb click addresses the same index in the reordered grid.
  await page.locator(".filmstrip-thumb").nth(2).click();
  await expect(page.locator("#vhFile")).toHaveText("order-b.ithmb");
  await expect(page.locator("#viewerPos")).toHaveText("3 / 4");
  const clickedCard = await page.locator(".file-card").nth(2).getAttribute("data-card-id");
  await expect(page.locator(".filmstrip-thumb.active")).toHaveAttribute(
    "data-filmstrip-card",
    clickedCard!,
  );
});

test("grid arrow keys clamp focus at the first and last card", async ({ page }) => {
  await openDecoder(page, 1440);
  await page.setInputFiles("#fileInput", [
    fixture("garbage.ithmb"),
    fixture("test1.ithmb"),
    fixture("truncated.ithmb"),
  ]);
  await settled(page);

  const activeCardId = () =>
    page.evaluate(
      () => document.activeElement?.closest?.(".file-card")?.getAttribute("data-card-id") ?? null,
    );
  const gridIds = await page
    .locator(".file-card")
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-card-id")));
  expect(gridIds).toHaveLength(3);

  await page.locator(".file-card").first().focus();
  expect(await activeCardId()).toBe(gridIds[0]);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  expect(await activeCardId()).toBe(gridIds[0]);

  await page.keyboard.press("ArrowRight");
  expect(await activeCardId()).toBe(gridIds[1]);
  await page.keyboard.press("ArrowRight");
  expect(await activeCardId()).toBe(gridIds[2]);
  // At the end, more arrows must neither wrap nor leave the grid.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  expect(await activeCardId()).toBe(gridIds[2]);
  expect(await page.evaluate(() => document.activeElement?.closest(".file-card") !== null)).toBe(
    true,
  );

  // Still exactly one roving tab stop, and it is the focused card.
  const tabStops = await page
    .locator(".file-card")
    .evaluateAll((cards) => cards.map((card) => (card as HTMLElement).tabIndex));
  expect(tabStops).toEqual([-1, -1, 0]);
});
