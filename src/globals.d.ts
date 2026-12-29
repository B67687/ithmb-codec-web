// globals.d.ts — precise types for the legacy global boundaries that the
// migration cannot remove without changing runtime behavior. NO `any` here:
// every global is declared with an exact shape.

// nav.js owns the accessible confirm dialog; this is the one typed declaration
// of its contract. The decoder reaches it through the confirm() wrapper in
// utils.ts (no second hand-written `IthmbConfirm` type anywhere).
interface IthmbConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
}

/** decoder-boot.js (classic script in <head>) owns the WASM download. */
interface IthmbBootProgress {
  stage: string;
  loaded: number;
  total: number;
  pct: number;
}

interface IthmbBootApi {
  load(): Promise<ArrayBuffer>;
  reset(): void;
  onProgress(fn: (state: IthmbBootProgress) => void): () => void;
  progress: IthmbBootProgress;
  setStage(stage: string): void;
  ready(): void;
  hide(): void;
}

/** decoder-watchdog.js owns the failure panel and the retry hook. */
interface IthmbAppFailureApi {
  showFailure(body: string, detail?: string): void;
  hideFailure(): void;
  onRetry(handler: (() => Promise<void>) | null): void;
  isReady(): boolean;
}

interface Window {
  // i18n.js (an ES module) publishes window hooks so classic scripts that cannot
  // `import` (nav.js, footer.js) can still read translations. footer.js polls
  // for window.t, so it is intentionally optional.
  t?: (key: string, params?: Record<string, string | number>) => string;
  setLang?: (lang: string) => void;
  IthmbConfirm?: (options: IthmbConfirmOptions) => Promise<boolean>;
  /** Set once a confirmed destructive action may leave the page (beforeunload guard). */
  IthmbAllowUnload?: boolean;
  IthmbTheme?: {
    get(): string;
    set(theme: string): void;
    toggle(): void;
    /** Subscribe to every theme change applied by the theme owner. */
    subscribe(fn: (theme: string) => void): () => void;
  };
  I18N?: {
    lang: string;
    strings: Record<string, string>;
    loaded: boolean;
  };
  /** decoder-boot.js: present from <head>, before the module graph runs. */
  __ithmbBoot?: IthmbBootApi;
  /** decoder-watchdog.js: present from <head>. */
  IthmbAppFailure?: IthmbAppFailureApi;
  /** Set by app.js once the decoder is usable. */
  IthmbDecoderReady?: boolean;
  /** Set by app.js as its first statement, so the watchdog can tell a dead
   *  module graph from a slow init. */
  __ithmbAppModuleRan?: boolean;
  /** Set by the watchdog when it has already replaced the page with its panel. */
  __ithmbFailureShown?: boolean;
  /** Files dropped before app.js attached its handlers (see src/drag-guard.ts). */
  __ithmbPendingDrop?: { files: File[]; at: number } | undefined;
}
