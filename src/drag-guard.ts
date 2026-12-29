// drag-guard.ts — a classic script loaded in <head>, before the module graph.
//
// Why it exists: the decoder attaches its drag handlers from app.js, which is
// an ES module. On a cold cache (every deploy changes the asset hashes) there
// is a window where a dropped file has no handler, and the browser does what it
// always does with a file dropped on a page: opens or downloads it. That is the
// "it sometimes misses the drop and downloads my files" bug.
//
// This guard prevents that default for file drags as soon as the document is
// parsing, and stashes the files so app.js can process them when it boots.
(() => {
  interface PendingDrop {
    files: File[];
    at: number;
  }
  const w = window as unknown as { __ithmbPendingDrop?: PendingDrop };

  // Not gated on dataTransfer.types: Safari does not expose types during
  // dragover, and a gated preventDefault there leaves the drop to the browser.
  document.addEventListener("dragover", (event) => {
    event.preventDefault();
  });

  document.addEventListener("drop", (event) => {
    event.preventDefault();
    const dt = (event as DragEvent).dataTransfer;
    if (!dt) return;
    const files = Array.from(dt.files ?? []);
    if (files.length === 0) return;
    w.__ithmbPendingDrop = { files, at: Date.now() };
  });
})();
