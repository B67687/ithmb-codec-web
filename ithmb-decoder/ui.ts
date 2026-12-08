import { resetCards, successCount } from "./cards.js";
import { decodeFile } from "./decoder.js";
import { createFilmstripThumb } from "./filmstrip.js";
import { fileFingerprint } from "./file-digest.js";
import { t } from "./i18n.js";
import { LIMIT_VALUES, LIMITS, admitSessionFile, resetSession } from "./limits.js";
import { S, processedFileIds } from "./state.js";
import { escapeHtml, showToast } from "./utils.js";
import { openViewer, updateToolbar } from "./viewer.js";

const fileList = document.getElementById("file-list")!;

// Polite live-region announcement (top-level #liveStatus, role=status).
function announce(message: string): void {
  const el = document.getElementById("liveStatus");
  if (!el) return;
  el.textContent = "";
  window.setTimeout(() => {
    el.textContent = message;
  }, 50);
}

// Dedupe by content hash + filename (same name + same content = duplicate),
// then apply per-session caps across every Add-file batch (F01). The
// fingerprint covers the WHOLE file (fingerprint.ts) — hashing only the first
// 256 bytes silently dropped genuinely different files (MT-017).
//
// One result card. Markup mirrors the design-lab reference card: thumbnail
// first, then a compact body (name / decoded line / save action). The info
// panel the decoder fills in later lives in `.info-slot` so it never sits on
// top of the thumbnail.
function addFileCard(file: File): string {
  S.cardCount++;
  const cardId = "card-" + ++S.globalCardIdCounter;
  const card = document.createElement("article");
  card.className = "file-card";
  card.dataset.cardId = cardId;
  card.style.setProperty("--card-order", String(S.cardCount % 8));
  card.id = cardId;
  card.tabIndex = -1;
  card.setAttribute("role", "group");
  card.setAttribute("aria-roledescription", t("viewer.cardRole"));
  card.setAttribute("aria-label", file.name + " — " + t("viewer.openHint"));
  card.innerHTML = `
        <div class="preview" style="display:none"></div>
        <div class="result__body">
          <b class="name">${escapeHtml(file.name)}</b>
          <div class="status loading"><span class="spinner"></span> ${t("viewer.decoding")}</div>
          <div class="info-slot"></div>
        </div>
      `;
  fileList.appendChild(card);
  // Roving tabindex: the first card is the single grid tab stop.
  if (S.cardCount === 1) card.tabIndex = 0;
  createFilmstripThumb(cardId);
  return cardId;
}

export interface BatchSkips {
  unsupported: number;
  tooLarge: number;
  duplicates: number;
  fileCap: number;
  byteCap: number;
  folders: number;
  accepted: number;
}

export const emptySkips = (): BatchSkips => ({
  unsupported: 0,
  tooLarge: 0,
  duplicates: 0,
  fileCap: 0,
  byteCap: 0,
  folders: 0,
  accepted: 0,
});

// One summary for every skip reason instead of stacked toasts (edge-audit
// F08). It is announced in the live region, floats above the layout, clears
// itself after 5s, and animates both in and out.
const BATCH_NOTICE_MS = 5_000;
const BATCH_NOTICE_EXIT_MS = 220;
let batchNoticeTimer: number | null = null;
let batchNoticeHideTimer: number | null = null;
let batchNoticeGeneration = 0;

export function showBatchSummary(skips: BatchSkips): boolean {
  const totalSkipped =
    skips.unsupported +
    skips.tooLarge +
    skips.duplicates +
    skips.fileCap +
    skips.byteCap +
    skips.folders;
  if (totalSkipped === 0) return false;
  const notice = document.getElementById("batchNotice");
  const parts: string[] = [];
  if (skips.accepted > 0) parts.push(t("ui.summaryAccepted", { n: skips.accepted }));
  if (skips.unsupported > 0) parts.push(t("ui.summaryUnsupported", { n: skips.unsupported }));
  if (skips.tooLarge > 0)
    parts.push(t("ui.summaryTooLarge", { n: skips.tooLarge, mb: LIMIT_VALUES.fileMb }));
  if (skips.duplicates > 0) parts.push(t("ui.summaryDuplicates", { n: skips.duplicates }));
  if (skips.fileCap > 0)
    parts.push(t("ui.summaryFileCap", { n: skips.fileCap, max: LIMIT_VALUES.sessionFiles }));
  if (skips.byteCap > 0)
    parts.push(t("ui.summaryByteCap", { n: skips.byteCap, mb: LIMIT_VALUES.sessionMb }));
  if (skips.folders > 0) parts.push(t("ui.summaryFolders", { n: skips.folders }));
  const text = parts.join(" · ");
  if (notice) {
    const body = notice.querySelector(".batch-notice__text");
    if (body) body.textContent = text;
    if (batchNoticeTimer !== null) window.clearTimeout(batchNoticeTimer);
    if (batchNoticeHideTimer !== null) window.clearTimeout(batchNoticeHideTimer);
    notice.hidden = false;
    notice.classList.remove("is-hiding");
    notice.dataset.reasons = JSON.stringify(skips);
    // The opacity transition needs one frame after removing [hidden].
    window.requestAnimationFrame(() => notice.classList.add("is-visible"));
    const generation = ++batchNoticeGeneration;
    batchNoticeTimer = window.setTimeout(() => {
      if (generation === batchNoticeGeneration) dismissBatchSummary();
    }, BATCH_NOTICE_MS);
  }
  // Keep the legacy toast for a single-reason folder drop before the loaded
  // shell exists; everything else is in the persistent summary.
  if (!notice) showToast(text);
  announce(t("ui.summaryLive", { text }));
  return true;
}

export function dismissBatchSummary(): void {
  const notice = document.getElementById("batchNotice");
  if (!notice || notice.hidden) return;
  batchNoticeGeneration++;
  if (batchNoticeTimer !== null) {
    window.clearTimeout(batchNoticeTimer);
    batchNoticeTimer = null;
  }
  if (batchNoticeHideTimer !== null) window.clearTimeout(batchNoticeHideTimer);
  notice.classList.remove("is-visible");
  notice.classList.add("is-hiding");
  batchNoticeHideTimer = window.setTimeout(() => {
    notice.hidden = true;
    notice.classList.remove("is-hiding");
    batchNoticeHideTimer = null;
  }, BATCH_NOTICE_EXIT_MS);
}

function isFailedCard(card: HTMLElement): boolean {
  return card.classList.contains("is-failure") || card.classList.contains("is-error");
}

/**
 * Put decoded images before failures without changing the order inside either
 * group. Called only after a batch has settled, so cards never jump while
 * their status is still being resolved.
 */
function sortResultCards(): void {
  const cards = [...fileList.querySelectorAll<HTMLElement>(".file-card")];
  if (cards.length < 2) return;
  const active = S.viewerIndex >= 0 ? cards[S.viewerIndex] : undefined;
  const activeId = active?.dataset.cardId;
  const sorted = cards
    .map((card, index) => ({ card, index }))
    .sort(
      (a, b) => Number(isFailedCard(a.card)) - Number(isFailedCard(b.card)) || a.index - b.index,
    )
    .map((entry) => entry.card);

  for (const card of sorted) fileList.appendChild(card);

  // Keep a single roving tab stop at the new first card, unless the user's
  // focus is already inside a card (moving a focused node preserves focus).
  let focusedCard = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
    ".file-card",
  );
  if (!focusedCard && S.lastFocusedCardId) {
    focusedCard = sorted.find((card) => card.dataset.cardId === S.lastFocusedCardId) ?? null;
  }
  const focusedCardId = focusedCard?.getAttribute("data-card-id");
  for (const card of sorted) card.tabIndex = -1;
  if (focusedCardId) {
    const focused = sorted.find((card) => card.dataset.cardId === focusedCardId);
    if (focused) focused.tabIndex = 0;
  } else {
    sorted[0]!.tabIndex = 0;
  }
  if (focusedCard && document.contains(focusedCard)) focusedCard.focus({ preventScroll: true });

  // Keep the filmstrip in the same order as the cards.
  const track = document.getElementById("filmstripTrack");
  if (track) {
    for (const card of sorted) {
      const thumb = track.querySelector<HTMLElement>(
        `[data-filmstrip-card="${card.dataset.cardId}"]`,
      );
      if (thumb) track.appendChild(thumb);
    }
  }

  if (activeId) {
    let nextIndex = sorted.findIndex((card) => card.dataset.cardId === activeId);
    if (nextIndex < 0) nextIndex = 0;
    // If the viewer was showing a failure while successes exist, lead with the
    // first successful image; otherwise keep the user's current card.
    const firstSuccess = sorted.findIndex((card) => !isFailedCard(card));
    if (firstSuccess >= 0 && isFailedCard(sorted[nextIndex]!)) nextIndex = firstSuccess;
    S.viewerIndex = nextIndex;
    const container = document.getElementById("viewer-container");
    if (container && container.style.display !== "none") openViewer(nextIndex);
  }
}

// Serialize batches. Two quick drops used to enter the "first batch" branch
// together and wipe each other's cards, dedupe set and viewer state.
let processQueue: Promise<void> = Promise.resolve();

export function processFiles(files: File[]): Promise<void> {
  const run = processQueue.then(() => processFilesNow(files));
  processQueue = run.catch(() => {});
  return run;
}

async function processFilesNow(files: File[]): Promise<void> {
  const isFirstBatch = fileList.children.length === 0;

  if (isFirstBatch) {
    // Full reset for the first batch of the session.
    fileList.innerHTML = "";
    S.cardCount = 0;
    S.globalCardIdCounter = 0;
    S.totalFiles = 0;
    resetCards();
    resetSession();
    processedFileIds.clear();
    const filmstrip = document.getElementById("viewer-filmstrip");
    if (filmstrip) {
      for (const thumb of filmstrip.querySelectorAll(".filmstrip-thumb")) thumb.remove();
    }
    const pos = document.getElementById("viewerPos");
    if (pos) pos.textContent = "0 / 0";
    S.viewerIndex = -1;
  }

  // Dedup by content hash + filename (same name + same content = duplicate),
  // then apply per-session caps across every Add-file batch (F01).
  const valid: File[] = [];
  const skips = emptySkips();
  for (const f of files) {
    const n = f.name.toLowerCase();
    const isIthmb = n.endsWith(".ithmb") || n.endsWith(".ipm");
    if (!isIthmb) {
      skips.unsupported++;
      continue;
    }
    if (f.size > LIMITS.FILE_BYTES) {
      skips.tooLarge++;
      continue;
    }
    // Dedupe on the full-content fingerprint (MT-017). A File object the
    // browser cannot read must not abort the whole batch (WebKit on some
    // Windows builds intermittently fails File reads): skip dedupe for that
    // file and let the decoder's error path report it per card.
    let fingerprint: string;
    try {
      fingerprint = await fileFingerprint(f);
    } catch {
      fingerprint = "unreadable-" + Math.random().toString(36).slice(2);
    }
    const key = n + "::" + fingerprint;
    if (processedFileIds.has(key)) {
      skips.duplicates++;
      continue;
    }
    processedFileIds.add(key);
    const admitted = admitSessionFile(f.size);
    if (!admitted.ok) {
      skips[admitted.reason === "fileCap" ? "fileCap" : "byteCap"]++;
      continue;
    }
    valid.push(f);
  }
  skips.accepted = valid.length;
  showBatchSummary(skips);

  S.totalFiles += valid.length;
  S.pendingDecodes += valid.length;
  S.resultsSettling = valid.length > 0;
  const successBefore = successCount();
  if (valid.length > 0) announce(t("decoder.liveDecoding", { n: valid.length }));
  const cardCountBefore = [...fileList.querySelectorAll(".file-card")].length;
  const CONCURRENCY = 4;
  let viewerOpened = false;
  for (let i = 0; i < valid.length; i += CONCURRENCY) {
    const batch = valid.slice(i, i + CONCURRENCY);
    const cardIds = batch.map((file) => addFileCard(file));
    if (!viewerOpened) {
      openViewer(isFirstBatch ? 0 : cardCountBefore + i);
      viewerOpened = true;
    }
    await Promise.all(
      batch.map((file, j) => {
        const id = cardIds[j];
        if (id === undefined) return Promise.resolve();
        return decodeFile(file, id).finally(() => {
          S.pendingDecodes = Math.max(0, S.pendingDecodes - 1);
          updateToolbar();
        });
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (valid.length > 0) {
    sortResultCards();
    // A new batch is a new orientation point: jump the inner results grid to
    // the top. This is intentionally instant; smooth scrolling would race the
    // DOM reorder and the user's own scroll gesture.
    const results = document.getElementById("file-list");
    if (results) results.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (!fileList.querySelector(".file-card")) {
      const viewer = document.getElementById("viewer-container");
      if (viewer) viewer.style.display = "none";
      S.viewerIndex = -1;
      document.body.dataset.viewerState = "closed";
    }
  }
  S.resultsSettling = false;
  updateToolbar();

  if (valid.length > 0) {
    const images = successCount() - successBefore;
    const failed = valid.length - images;
    announce(
      failed > 0
        ? t("decoder.liveDoneMixed", { n: images, f: failed })
        : t("decoder.liveDone", { n: images }),
    );
    if (isFirstBatch) {
      const title = document.getElementById("loadedTitle");
      // Never steal focus while a modal dialog is open (edge-audit F19).
      if (title && !document.body.classList.contains("modal-open")) {
        title.focus({ preventScroll: true });
      }
    }
  }
}
