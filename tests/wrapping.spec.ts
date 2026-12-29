import { expect, test } from "@playwright/test";

// Display copy is editorial: it must wrap at a sensible clause or sentence,
// never leave a one/two-character orphan or start a line with closing
// punctuation. Natural wrapping is fine for body prose; this gate is for the
// large lede/deck text where a bad break is immediately visible.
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
const SELECTORS = [
  ".t-lede",
  ".home-hero .subtitle",
  ".privacy-deck",
  ".section-head .t-lede",
  ".notfound-page .error-section p",
];
const CLOSING_PUNCT = /^[，。、；：！？）》」』]/;
const PARTICLE_LEAD = /^[的了着过吗呢吧啊呀嘛]/;

type BadLine = {
  selector: string;
  lines: string[];
  lastWidth: number;
  lastChars: number;
  startsWithClosingPunct: boolean;
  startsWithParticle: boolean;
};

for (const width of [1440, 1024, 834, 768, 680, 640, 560, 480, 430, 390, 375, 360, 320]) {
  test(`display copy has no orphan or punctuation-led lines at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const failures: BadLine[] = [];

    for (const url of PAGES) {
      await page.goto(url, { waitUntil: "networkidle" });
      const bad = await page.evaluate(
        ({ selectors, closingSource, particleSource }) => {
          const closing = new RegExp(closingSource);
          const particleLead = new RegExp(particleSource);
          const results: BadLine[] = [];
          for (const selector of selectors) {
            for (const el of document.querySelectorAll(selector)) {
              const style = getComputedStyle(el);
              if (style.display === "none" || style.visibility === "hidden") continue;
              const fontSize = Number.parseFloat(style.fontSize) || 16;
              const lines = new Map<number, { text: string; right: number }>();
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              let node: Node | null;
              while ((node = walker.nextNode())) {
                const text = node.textContent ?? "";
                if (!text.trim()) continue;
                for (let i = 0; i < text.length; i++) {
                  const range = document.createRange();
                  range.setStart(node, i);
                  range.setEnd(node, i + 1);
                  const rect = range.getClientRects()[0];
                  const ch = text[i];
                  if (!rect || !ch) continue;
                  const top = Math.round(rect.top);
                  const prev = lines.get(top);
                  if (prev) {
                    prev.text += ch;
                    prev.right = Math.max(prev.right, rect.right);
                  } else {
                    lines.set(top, { text: ch, right: rect.right });
                  }
                }
              }
              const ordered = [...lines.entries()]
                .sort((a, b) => a[0] - b[0])
                .map(([, value]) => value);
              if (ordered.length < 2) continue;
              const last = ordered.at(-1);
              if (!last) continue;
              const lastText = last.text.trim();
              const lastChars = [...lastText].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).length;
              const lastWidth = Math.round(last.right - el.getBoundingClientRect().left);
              const startsWithClosingPunct = closing.test(lastText);
              const startsWithParticle = particleLead.test(lastText);
              if (
                lastChars <= 2 ||
                lastWidth < fontSize * 3.2 ||
                startsWithClosingPunct ||
                startsWithParticle
              ) {
                results.push({
                  selector,
                  lines: ordered.map((line) => line.text.trim()),
                  lastWidth,
                  lastChars,
                  startsWithClosingPunct,
                  startsWithParticle,
                });
              }
            }
          }
          return results;
        },
        {
          selectors: SELECTORS,
          closingSource: CLOSING_PUNCT.source,
          particleSource: PARTICLE_LEAD.source,
        },
      );
      for (const item of bad) failures.push(item);
    }

    expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  });
}
