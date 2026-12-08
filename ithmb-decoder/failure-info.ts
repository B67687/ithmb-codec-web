import { documentLocale, pagePath, t } from "./i18n.js";
import { escapeHtml, formatSize } from "./utils.js";
import { openCandidatePanel } from "./candidate-ui.js";
import { classifyFailure, type FailureMode } from "./decode-pipeline.js";

export type { FailureMode };

/** One classifier for every failure surface. */
export const failureMode = classifyFailure;

export interface FailureInfoParams {
  cardId: string;
  bytes: Uint8Array;
  prefix: number;
  fileSize: number;
  mode?: FailureMode;
  /** Full source file, used only when the user asks for candidate previews. */
  sourceFile?: File;
}

function diagnosticText(
  mode: FailureMode,
  prefix: number,
  fileSize: number,
  bytes: Uint8Array,
): string {
  return [
    "ITHMB Decoder decode diagnostics",
    `mode: ${mode}`,
    `prefix: ${prefix}`,
    `file size: ${formatSize(fileSize)} (${fileSize} bytes)`,
    `bytes read: ${bytes.length}`,
    `locale: ${documentLocale()}`,
    `page: ${window.location.pathname}`,
    `viewport: ${window.innerWidth}x${window.innerHeight}`,
    `browser: ${navigator.userAgent}`,
  ].join("\n");
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API can be unavailable in older browsers or denied by a
    // permission policy. Fall back to a temporary textarea; never upload.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

// The failure state without the old contribute workflow: why the file could
// not be decoded plus useful next steps (GitHub issues, guide, privacy, try
// another file). Used by the result card ("card" layout) and the viewer band
// ("band" layout) so both surfaces stay identical across language switches.
export function createFailureInfo(
  { cardId, bytes, prefix, fileSize, mode = "damaged", sourceFile }: FailureInfoParams,
  layout: "band" | "card" = "band",
): HTMLDivElement {
  const box = document.createElement("div");
  box.className = "failure-info failure-info--" + layout;
  box.dataset.card = cardId;

  const isEmpty = bytes.length === 0;
  const why =
    mode === "database"
      ? t("failure.whyDatabase")
      : isEmpty
        ? t("failure.whyEmpty")
        : mode === "damaged"
          ? t("failure.whyDamaged")
          : t("failure.whyUnknown");
  const title =
    mode === "database"
      ? t("failure.databaseTitle")
      : mode === "damaged"
        ? t("failure.damagedTitle")
        : t("failure.unknownTitle");
  const meta = t("failure.meta", { prefix, size: formatSize(fileSize) });

  // Page hrefs are asked for by registry key, never hand-written: the guide and
  // privacy URLs in this failure panel cannot drift from the route table.
  const lang = documentLocale() === "zh" ? "zh" : "en";
  const guideHref = pagePath("guide", lang);
  const privacyHref = pagePath("privacy", lang);
  const issues = "https://github.com/B67687/ithmb-codec/issues";

  const head =
    layout === "band"
      ? `<div class="failure-info__head">
        <div class="failure-info__heading">
          <h4 class="failure-info__title">${escapeHtml(title)}</h4>
          <p class="failure-info__meta">${escapeHtml(meta)}</p>
        </div>
      </div>`
      : "";

  const candidate =
    mode !== "database" && bytes.length >= 16
      ? `<button type="button" class="failure-info__candidates" data-candidate-decode>${t("failure.tryCandidates")}</button>`
      : "";
  const issue = `<a href="${issues}" target="_blank" rel="noopener noreferrer">${t("failure.reportIssue")}<span class="sr-only">${t("a11y.opensNewTab")}</span></a>`;
  const guide = `<a href="${guideHref}" target="_blank" rel="noopener noreferrer">${t("failure.nextGuide")}<span class="sr-only">${t("a11y.opensNewTab")}</span></a>`;
  const privacy = `<a href="${privacyHref}" target="_blank" rel="noopener noreferrer">${t("failure.nextPrivacy")}<span class="sr-only">${t("a11y.opensNewTab")}</span></a>`;
  const copy = `<button type="button" class="failure-info__copy" data-copy-diagnostics title="${escapeHtml(t("failure.diagnosticsPrivacy"))}">${t("failure.copyDiagnostics")}</button>`;
  const tryAnother = `<button type="button" class="failure-info__try" data-open-picker>${t("failure.nextTry")}</button>`;

  box.innerHTML =
    layout === "band"
      ? `
    ${head}
    <p class="failure-info__why">${escapeHtml(why)}</p>
    <div class="failure-info__primary-actions">${candidate}${tryAnother}</div>
    <p class="failure-info__links failure-info__links--utility">
      ${issue}<span aria-hidden="true">·</span>${guide}<span aria-hidden="true">·</span>${privacy}<span aria-hidden="true">·</span>${copy}
    </p>`
      : `
    <p class="failure-info__why">${escapeHtml(why)}</p>
    <p class="failure-info__links">
      ${issue}<span aria-hidden="true">·</span>${guide}<span aria-hidden="true">·</span>${privacy}<span aria-hidden="true">·</span>${candidate}<span aria-hidden="true">·</span>${copy}<span aria-hidden="true">·</span>${tryAnother}
    </p>`;

  const candidateButton = box.querySelector<HTMLButtonElement>("[data-candidate-decode]");
  if (candidateButton) {
    candidateButton.addEventListener("click", async () => {
      const fullBytes = sourceFile ? new Uint8Array(await sourceFile.arrayBuffer()) : bytes;
      openCandidatePanel(fullBytes);
    });
  }

  const copyButton = box.querySelector<HTMLButtonElement>("[data-copy-diagnostics]");
  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await copyText(diagnosticText(mode, prefix, fileSize, bytes));
      const original = t("failure.copyDiagnostics");
      copyButton.textContent = ok ? t("failure.copied") : t("failure.copyFailed");
      window.setTimeout(() => {
        copyButton.textContent = original;
      }, 1600);
    });
  }

  return box;
}
