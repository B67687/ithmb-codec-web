import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// Repo names are lowercase on GitHub now. Old mixed-case references redirect
// today, but they are stale links and make search/source auditing confusing.
// The archived C# repo is the one deliberate exception: its actual name is
// still `Ithmb-Codec-CSharp`.
const ROOT = path.resolve(__dirname, "..");
const SKIP = new Set([
  ".git",
  "node_modules",
  "test-results",
  "playwright-report",
  "_site",
  ".cache",
]);
const SELF = path.resolve(__filename);
const TEXT_EXT = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".mts",
  ".json",
  ".md",
  ".txt",
  ".yml",
  ".yaml",
  ".sh",
  ".toml",
  ".svg",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && TEXT_EXT.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

test("no stale mixed-case repository names", () => {
  const patched = "Ithmb-Codec-CSharp";
  const findings: string[] = [];

  for (const file of walk(ROOT)) {
    if (file === SELF) continue;
    const text = fs.readFileSync(file, "utf8").replaceAll(patched, "ARCHIVED_CSHARP");
    for (const [lineNo, line] of text.split("\n").entries()) {
      if (/Ithmb-Codec|ImageGlass-Ithmb-Plugin/.test(line)) {
        findings.push(`${path.relative(ROOT, file)}:${lineNo + 1}: ${line.trim().slice(0, 160)}`);
      }
    }
  }

  expect(findings, findings.join("\n")).toEqual([]);
});
