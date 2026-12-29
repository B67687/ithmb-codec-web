import { expect, test } from "@playwright/test";
import { PROTECTED_UNITS } from "../scripts/protected-copy.mts";

// Line-break gate for body copy (the existing wrapping spec only covers short
// display copy). Fails when:
//   - a protected unit (product name, extension, quoted label) is split
//   - a line starts with closing punctuation
//   - a line ends with opening punctuation
//   - a quoted label starts a line right after a Han character
//   - a nowrap span causes horizontal overflow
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
];
const WIDTHS = [1440, 1280, 1024, 834, 768, 640, 560, 480, 430, 390, 375, 360, 320];
const CLOSING = "，。、；：！？）》」』”’";
const OPENING = "（《「『“‘";

type Failure = { rule: string; where: string; around: string };

for (const width of WIDTHS) {
  test(`body copy breaks cleanly at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const failures: Failure[] = [];

    for (const url of PAGES) {
      await page.goto(url, { waitUntil: "networkidle" });
      const pageFailures = await page.evaluate(
        ({ units, closing, opening }) => {
          const out: Failure[] = [];
          const excerpt = (text: string, at: number) =>
            text.slice(Math.max(0, at - 8), at + 8).replace(/\s+/g, " ");
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node: Node | null;
          while ((node = walker.nextNode())) {
            const text = node.textContent ?? "";
            if (text.trim().length < 4) continue;
            const parent = node.parentElement;
            if (!parent) continue;
            // Mirrors the build rule: links and code keep their own wrapping.
            if (parent.closest(".nowrap, a, code, pre, samp, kbd")) continue;
            const style = getComputedStyle(parent);
            if (style.display === "none" || style.visibility === "hidden") continue;

            const range = document.createRange();
            const lineOf: number[] = [];
            let prevTop: number | null = null;
            let line = 0;
            for (let i = 0; i < text.length; i++) {
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const rect = range.getBoundingClientRect();
              if (rect.width === 0 && rect.height === 0) {
                lineOf.push(line);
                continue;
              }
              const top = Math.round(rect.top);
              if (prevTop !== null && Math.abs(top - prevTop) > 2) line += 1;
              lineOf.push(line);
              prevTop = top;
            }

            for (let i = 1; i < text.length; i++) {
              if (lineOf[i] === lineOf[i - 1]) continue;
              const prev = text[i - 1] ?? "";
              const next = text[i] ?? "";
              if (closing.includes(next))
                out.push({
                  rule: "closing punctuation starts a line",
                  where: "line start",
                  around: excerpt(text, i),
                });
              if (opening.includes(prev))
                out.push({
                  rule: "opening punctuation ends a line",
                  where: "line end",
                  around: excerpt(text, i),
                });
              // A declared quoted label must never start a line. Inline quotes
              // in ordinary prose are allowed; only the listed labels are
              // semantic units (the user's 卡片上会标 / “第 1 帧” case).
            }

            for (const unit of units) {
              let from = 0;
              for (;;) {
                const at = text.indexOf(unit, from);
                if (at < 0) break;
                if (unit.startsWith("“") && at > 0 && lineOf[at] !== lineOf[at - 1]) {
                  out.push({
                    rule: "quoted label starts a line",
                    where: unit,
                    around: excerpt(text, at),
                  });
                }
                const last = at + unit.length - 1;
                if (last < text.length && lineOf[at] !== lineOf[last]) {
                  out.push({
                    rule: "protected unit split",
                    where: unit,
                    around: excerpt(text, at),
                  });
                }
                from = at + unit.length;
              }
            }
          }
          return out;
        },
        { units: PROTECTED_UNITS as string[], closing: CLOSING, opening: OPENING },
      );
      for (const f of pageFailures) failures.push({ ...f, where: `${f.where} (${url})` });
    }

    // Only our own spans matter here: a page-wide overflow may be pre-existing
    // layout debt, but a .nowrap unit that runs past the viewport is ours.
    const overflowing = await page.evaluate(() => {
      const vw = window.innerWidth;
      const out: string[] = [];
      const inScroller = (el: HTMLElement): boolean => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if (ox === "auto" || ox === "scroll" || ox === "hidden") return true;
        }
        return false;
      };
      for (const el of document.querySelectorAll<HTMLElement>(".nowrap")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (inScroller(el)) continue;
        if (r.right > vw + 1 || r.left < -1) out.push(el.textContent ?? "");
      }
      return out;
    });
    expect(overflowing, "nowrap unit wider than the viewport").toEqual([]);

    expect(failures.slice(0, 25), `${failures.length} bad line break(s) at ${width}px`).toEqual([]);
  });
}
