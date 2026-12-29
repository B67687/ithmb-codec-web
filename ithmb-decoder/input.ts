export function setupHoldRepeat(elementId: string, action: () => void): void {
  const el = document.getElementById(elementId);
  if (!el) return;
  let timer: number | null = null;
  let pending: number | null = null;
  let detach: (() => void) | null = null;

  // Stop any repeat in flight and detach its cancel listeners. Without the
  // explicit removeEventListener, every press would leave the listener that
  // did not fire registered forever (mousedown registers mouseup + mouseleave,
  // only one of which ever fires).
  const stop = (): void => {
    if (pending !== null) {
      clearTimeout(pending);
      pending = null;
    }
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    if (detach) {
      const fn = detach;
      detach = null;
      fn();
    }
  };

  // Fire once immediately, then every 30ms while held (after a 400ms
  // grace period). Shared by the mouse and touch paths — the only
  // difference is which events cancel the repeat.
  const startRepeat = (cancelEvents: string[]): void => {
    // A second press while a repeat is running replaces it instead of
    // stacking a second interval on the same button.
    stop();
    action();
    pending = window.setTimeout(() => {
      pending = null;
      timer = window.setInterval(action, 30);
    }, 400);
    const cancel = (): void => stop();
    detach = () => {
      for (const ev of cancelEvents) el.removeEventListener(ev, cancel);
    };
    for (const ev of cancelEvents) el.addEventListener(ev, cancel);
  };

  el.addEventListener("mousedown", () => {
    startRepeat(["mouseup", "mouseleave"]);
  });

  el.addEventListener("touchstart", (e) => {
    e.preventDefault();
    startRepeat(["touchend", "touchcancel"]);
  });

  // Native activation path: keyboard Enter/Space and programmatic .click()
  // produce a click with detail === 0. Pointer clicks (detail > 0) are already
  // handled by mousedown/touchstart above, so ignore them here to avoid
  // double-firing.
  el.addEventListener("click", (e) => {
    if (e.detail === 0) action();
  });
}
