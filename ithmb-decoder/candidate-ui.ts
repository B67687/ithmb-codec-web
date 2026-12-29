// candidate-ui.ts — the opt-in “possible decodes” dialog. It only previews;
// saving requires an explicit selection and the note is always visible.
import { generateCandidates, type CandidatePreview } from "./candidate.js";
import { t } from "./i18n.js";
import { PNG } from "./utils.js";

function labelFor(candidate: CandidatePreview): string {
  if (candidate.kind === "jpeg") {
    // A dedicated key: formatting the profile label and stripping its
    // punctuation would break on any copy edit (D17).
    return t("failure.candidateLabelJpeg", { w: candidate.width, h: candidate.height });
  }
  return t("failure.candidateLabel", {
    w: candidate.width,
    h: candidate.height,
    prefix: candidate.prefix,
  });
}

function savePreview(canvas: HTMLCanvasElement): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "candidate-recovery" + PNG.extension;
    link.click();
    // Revoke after the click task so WebKit can start the download (D17).
    window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }, PNG.mime);
}

export function openCandidatePanel(bytes: Uint8Array): void {
  const candidates = generateCandidates(bytes);
  const dialog = document.createElement("dialog");
  dialog.className = "candidate-dialog";
  dialog.setAttribute("aria-labelledby", "candidateTitle");

  const title = document.createElement("h2");
  title.id = "candidateTitle";
  title.textContent = t("failure.candidateTitle");

  const close = document.createElement("button");
  close.type = "button";
  close.className = "candidate-close";
  close.textContent = "×";
  close.setAttribute("aria-label", t("failure.candidateClose"));

  const header = document.createElement("header");
  header.className = "candidate-header";
  header.append(title, close);

  const note = document.createElement("p");
  note.className = "candidate-note";
  note.textContent = t("failure.candidateNote");

  const grid = document.createElement("div");
  grid.className = "candidate-grid";

  let selected: CandidatePreview | null = null;
  const save = document.createElement("button");
  save.type = "button";
  save.className = "btn btn-primary candidate-save";
  save.textContent = t("failure.candidateSave");
  save.disabled = true;

  if (candidates.length === 0) {
    const none = document.createElement("p");
    none.className = "candidate-empty";
    none.textContent = t("failure.candidateNone");
    grid.appendChild(none);
  } else {
    for (const candidate of candidates) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "candidate-option";
      option.setAttribute("aria-pressed", "false");
      option.append(candidate.canvas);
      const label = document.createElement("span");
      label.textContent = labelFor(candidate);
      option.appendChild(label);
      option.addEventListener("click", () => {
        selected = candidate;
        for (const el of grid.querySelectorAll(".candidate-option")) {
          el.classList.toggle("active", el === option);
          el.setAttribute("aria-pressed", el === option ? "true" : "false");
        }
        save.disabled = false;
      });
      option.addEventListener("dblclick", () => {
        option.click();
        savePreview(candidate.canvas);
      });
      grid.appendChild(option);
    }
  }

  save.addEventListener("click", () => {
    if (!selected) return;
    savePreview(selected.canvas);
  });

  const footer = document.createElement("footer");
  footer.className = "candidate-footer";
  footer.appendChild(save);

  dialog.append(header, note, grid, footer);
  document.body.appendChild(dialog);

  const dismiss = (): void => {
    dialog.close();
    dialog.remove();
  };
  close.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener("close", () => dialog.remove());

  dialog.showModal();
  close.focus();
}
