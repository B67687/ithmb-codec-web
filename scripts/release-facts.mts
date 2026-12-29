// release-facts.mts — generate docs/RELEASE-FACTS.md from the tree itself.
//
// The code-health audit (2026-12-08, finding "generated release facts") found
// that hand-written counts in RUNBOOK/TEST_STRATEGY/SOURCE-PUBLISH had drifted:
// artifact size, sitemap length, i18n key count and test totals were each stale
// by one or more releases. Docs that quote numbers rot; numbers that are
// generated do not.
//
// Contract:
//   - every value below is measured, never typed by hand;
//   - `bun run build:pages` must have run first, or the artifact row is skipped
//     with a warning (the rest still works);
//   - `--tests` also runs Playwright's listing (slow, ~15s) to count specs and
//     tests per browser project.
//
// Output: docs/RELEASE-FACTS.md (committed, published in the mirror).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const withTests = process.argv.includes("--tests");
const rel = (p: string) => path.join(root, p);

function sh(cmd: string, args: string[]): string {
  // spawnSync, not execFileSync: test reporters write their summary to stderr
  // and execFileSync only returns stdout.
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} exited ${r.status}: ${r.stderr?.trim()}`);
  }
  return `${r.stdout ?? ""}${r.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "").trim();
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(path.relative(root, p));
  }
  return out;
}

function countLines(file: string, filter: (line: string) => boolean): number {
  return readFileSync(rel(file), "utf8")
    .split("\n")
    .filter((l) => filter(l.trim())).length;
}

const facts: Array<[string, string, string]> = [];
const add = (label: string, value: string | number, source: string) =>
  facts.push([label, String(value), source]);

// ── product ───────────────────────────────────────────────────────────────
const pkg = JSON.parse(readFileSync(rel("package.json"), "utf8"));
add("Product version", pkg.version, "package.json");

// ── source ────────────────────────────────────────────────────────────────
const sha = sh("git", ["rev-parse", "HEAD"]);
const short = sh("git", ["rev-parse", "--short", "HEAD"]);
const branch = sh("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
const subject = sh("git", ["log", "-1", "--pretty=%s"]);
add("Source commit", `${short} (${branch})`, "git rev-parse");
add("Source subject", subject, "git log -1");
add("Full SHA", sha, "git rev-parse");

// ── deploy artifact ───────────────────────────────────────────────────────
if (existsSync(rel("_site"))) {
  const files = walk(rel("_site"));
  add("Artifact files", files.length, "_site/ walk");
  add("Artifact HTML pages", files.filter((f) => f.endsWith(".html")).length, "_site/ walk");
  const bytes = files.reduce((n, f) => n + statSync(path.join(root, f)).size, 0);
  add("Artifact size", `${(bytes / 1024 / 1024).toFixed(2)} MiB uncompressed`, "_site/ walk");
} else {
  console.warn("warn: _site/ missing — run `bun run build:pages` before this script");
}

// ── pages, sitemap, redirects ─────────────────────────────────────────────
const sitemap = readFileSync(rel("sitemap.xml"), "utf8");
add("Sitemap URLs", (sitemap.match(/<loc>/g) ?? []).length, "sitemap.xml");
const redirects = readFileSync(rel("_redirects"), "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.trim().startsWith("#"));
add("Redirect rules", redirects.length, "_redirects");

// ── i18n ──────────────────────────────────────────────────────────────────
const en = JSON.parse(readFileSync(rel("ithmb-decoder/locales/en.json"), "utf8"));
const zh = JSON.parse(readFileSync(rel("ithmb-decoder/locales/zh.json"), "utf8"));
add("Decoder locale keys (EN)", Object.keys(en).length, "locales/en.json");
add("Decoder locale keys (ZH)", Object.keys(zh).length, "locales/zh.json");

// ── public mirror allowlist ───────────────────────────────────────────────
const manifest = readFileSync(rel("public-manifest.txt"), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));
add("Public mirror files", manifest.length, "public-manifest.txt");

// ── tests ─────────────────────────────────────────────────────────────────
const specFiles = readdirSync(rel("tests")).filter((f) => f.endsWith(".spec.ts"));
add("Playwright spec files", specFiles.length, "tests/*.spec.ts");
const unitFiles = readdirSync(rel("tests/unit")).filter((f) => f.endsWith(".test.ts"));
add("Unit test files", unitFiles.length, "tests/unit/*.test.ts");

if (withTests) {
  // Prefer the local binary: npx needs a writable global npm cache, which CI and
  // sandboxed shells do not always have.
  const local = rel("node_modules/.bin/playwright");
  const out = existsSync(local)
    ? sh(local, ["test", "--list", "--reporter=list"])
    : sh("npx", ["playwright", "test", "--list", "--reporter=list"]);
  const lines = out.split("\n").filter((l) => l.includes("›"));
  const byProject = new Map<string, number>();
  for (const line of lines) {
    const m = line.match(/^\s*\[([^\]]+)\]/);
    if (m) byProject.set(m[1], (byProject.get(m[1]) ?? 0) + 1);
  }
  const perProject = [...byProject.entries()].map(([p, n]) => `${p} ${n}`).join(", ");
  const total = lines.length;
  add("Playwright tests (all projects)", total, "playwright test --list");
  if (perProject) add("Playwright tests per project", perProject, "playwright test --list");
  const unitOut = sh("bun", ["test", "tests/unit/"]);
  const pass = unitOut.match(/(\d+)\s+pass/);
  if (pass) add("Unit tests passing", pass[1], "bun test tests/unit/");
}

// ── render ────────────────────────────────────────────────────────────────
const generatedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z");
const body = [
  "# Release facts",
  "",
  "Generated by `bun scripts/release-facts.mts`" + (withTests ? " `--tests`" : "") + ".",
  "Do not edit by hand; re-run the script instead.",
  "",
  `Generated: ${generatedAt}`,
  "",
  "| Fact | Value | Measured from |",
  "| --- | --- | --- |",
  ...facts.map(([k, v, s]) => `| ${k} | ${v} | \`${s}\` |`),
  "",
];
writeFileSync(rel("docs/RELEASE-FACTS.md"), body.join("\n"));
console.log(`docs/RELEASE-FACTS.md written (${facts.length} facts)`);
for (const [k, v] of facts) console.log(`  ${k}: ${v}`);
