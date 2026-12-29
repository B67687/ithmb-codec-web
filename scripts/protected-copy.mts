// protected-copy.mts — keep names, extensions and quoted labels from breaking
// across a line. See work/WRAPPING-POLICY.md.
//
// The browser breaks Latin words at hyphens and CJK text between any two Han
// characters, so product names (`ithmb-codec`), file extensions (`.ithmb`) and
// short quoted labels ended up split across lines. A build-time pass wraps each
// protected unit in `<span class="nowrap">` in TEXT NODES ONLY, never in
// attributes, so hrefs and URLs stay copyable.
//
// Idempotent: text already inside a `.nowrap` span is skipped, so repeated
// builds never nest spans.

export const PROTECTED_UNITS: readonly string[] = [
  // Longest first so a shorter unit never pre-empts a longer one.
  "imageglass-ithmb-plugin",
  "ithmb-codec-web",
  "ithmb-codec.dev",
  "ithmb-codec",
  "ithmb-core",
  "PhotoDB",
  "ArtworkDB",
  "InterVariable-subset.woff2",
  "fflate-bundle.js",
  "ithmb-decoder",
  "wasm-bindgen",
  "third-party",
  "Apache-2.0",
  "User-Agent",
  "zune-image",
  "zune-core",
  "zune-jpeg",
  "command-line",
  "full-size",
  "disk-mode",
  "open-source",
  ".ithmb",
  ".ipm",
  // Quoted short labels that read badly when the quote starts a new line.
  // The verb is part of the unit: the break we saw was between 会标 and the
  // quote, so protecting only the quote would not have fixed it.
  "卡片上会标“第 1 帧，共 N 帧”",
  "会标“第 1 帧，共 N 帧”",
  "“第 1 帧，共 N 帧”",
  "第 1 帧",
  "第 N 帧",
].sort((a, b) => b.length - a.length);

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Longest-first alternation: the regex engine takes the first alternative that
 *  matches at a position, so longer units win over their own prefixes. */
const UNIT_RE = new RegExp(PROTECTED_UNITS.map(escapeRegExp).join("|"), "g");

const RAW_OPEN = /^<(script|style|pre|textarea)\b/i;
const RAW_CLOSE = /^<\/(script|style|pre|textarea)>/i;

/** Wrap protected units in `.nowrap` spans inside text nodes. Pure function. */
export function protectCopyHtml(html: string): string {
  const parts = html.split(/(<[^>]*>)/);
  const rawDepth: number[] = []; // script/style/pre/textarea
  const spanStack: boolean[] = []; // spans: is this one of our .nowrap spans?
  const codeDepth: number[] = []; // code/samp/kbd: filenames may wrap
  const anchorStack: boolean[] = []; // anchors: true = URL-like text, do not protect
  let changed = false;

  const linkTextOf = (from: number): string => {
    let text = "";
    for (let j = from + 1; j < parts.length; j++) {
      const look = parts[j];
      if (look === undefined) continue;
      if (/^<\/a>/i.test(look)) break;
      if (look.startsWith("<")) continue;
      text += look;
    }
    return text;
  };

  for (let i = 0; i < parts.length; i++) {
    const segment = parts[i];
    if (segment === undefined) continue;

    if (segment.startsWith("<")) {
      if (RAW_OPEN.test(segment)) rawDepth.push(1);
      else if (RAW_CLOSE.test(segment)) rawDepth.pop();
      else if (/^<span\b/i.test(segment)) {
        spanStack.push(/class="[^"]*\bnowrap\b/.test(segment));
      } else if (/^<\/span>/i.test(segment)) {
        spanStack.pop();
      } else if (/^<(code|samp|kbd)\b/i.test(segment)) {
        codeDepth.push(1);
      } else if (/^<\/(code|samp|kbd)>/i.test(segment)) {
        codeDepth.pop();
      } else if (/^<a\b/i.test(segment)) {
        // URL-like link text stays breakable: breaking at a hyphen in a URL is
        // normal, and an unbreakable run overflows a 320px screen.
        anchorStack.push(linkTextOf(i).includes("/"));
      } else if (/^<\/a>/i.test(segment)) {
        anchorStack.pop();
      }
      continue;
    }

    if (
      rawDepth.length > 0 ||
      codeDepth.length > 0 ||
      anchorStack.includes(true) ||
      spanStack.some(Boolean) ||
      !segment.trim()
    )
      continue;

    // One pass, longest-first: each match is consumed once, so a shorter unit
    // can never nest inside a longer one.
    const out = segment.replace(UNIT_RE, (match) => `<span class="nowrap">${match}</span>`);
    if (out !== segment) {
      parts[i] = out;
      changed = true;
    }
  }
  return changed ? parts.join("") : html;
}
