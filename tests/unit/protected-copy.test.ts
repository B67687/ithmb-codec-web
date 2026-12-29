import { describe, expect, it } from "bun:test";
import { PROTECTED_UNITS, protectCopyHtml } from "../../scripts/protected-copy.mts";

describe("protectCopyHtml", () => {
  it("wraps protected units in text nodes", () => {
    expect(protectCopyHtml("<p>Drop .ithmb or .ipm files</p>")).toBe(
      '<p>Drop <span class="nowrap">.ithmb</span> or <span class="nowrap">.ipm</span> files</p>',
    );
  });

  it("prefers the longest match (no nesting)", () => {
    const out = protectCopyHtml("<p>see ithmb-codec.dev and ithmb-codec</p>");
    expect(out).toContain('<span class="nowrap">ithmb-codec.dev</span>');
    expect(out).not.toContain('nowrap"><span class="nowrap"');
  });

  it("never touches attributes", () => {
    const html = '<p data-copy=".ithmb">Drop .ithmb</p>';
    const out = protectCopyHtml(html);
    expect(out).toContain('data-copy=".ithmb"');
    expect(out).toContain('<span class="nowrap">.ithmb</span>');
  });

  it("skips link and code text (URLs may break at hyphens)", () => {
    const html =
      '<a href="#">github.com/B67687/ithmb-codec-web</a><code>InterVariable-subset.woff2</code>';
    const out = protectCopyHtml(html);
    expect(out).toBe(html);
  });

  it("skips raw-text elements", () => {
    const html = "<script>const x = '.ithmb';</script><p>.ithmb</p>";
    const out = protectCopyHtml(html);
    expect(out).toContain("const x = '.ithmb';");
    expect(out).toContain('<p><span class="nowrap">.ithmb</span></p>');
  });

  it("is idempotent", () => {
    const html = "<p>Drop .ithmb, ithmb-codec.dev and “第 1 帧，共 N 帧”。</p>";
    const once = protectCopyHtml(html);
    const twice = protectCopyHtml(once);
    expect(twice).toBe(once);
  });

  it("covers the whole protected list", () => {
    expect(PROTECTED_UNITS.length).toBeGreaterThan(10);
  });
});
