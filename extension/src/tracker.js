// CutStream tracker: runs in every tab's top frame. It does nothing until the
// CutStream studio records this tab; then it streams pointer position, clicks
// and *where* typing happens (never which keys) so the studio can auto-zoom.
(() => {
  if (window.top !== window || window.__cutstreamTracker) return;
  window.__cutstreamTracker = true;

  const KIND = { move: 0, down: 1, key: 2, scroll: 3, hide: 4 };
  const MOVE_INTERVAL_MS = 33;
  const FLUSH_MS = 100;
  const token = crypto.randomUUID();

  // Lets the recording studio recognise this tab in its screen share. Set again
  // once the document is live: a handle set too early can be dropped.
  const setHandle = () => {
    try {
      navigator.mediaDevices?.setCaptureHandleConfig?.({
        handle: `cutstream:${token}`,
        exposeOrigin: false,
        permittedOrigins: ["*"],
      });
    } catch {
      // Older Chrome or an insecure page: no auto-zoom for this tab.
    }
  };
  setHandle();
  document.addEventListener("DOMContentLoaded", setHandle, { once: true });
  window.addEventListener("load", setHandle, { once: true });

  let port = null;
  let queue = [];
  let lastMove = 0;
  let flushTimer = 0;

  const hello = () => {
    try {
      chrome.runtime.sendMessage({ type: "tracker:hello", token }).catch(() => undefined);
    } catch {
      // Extension reloaded: this old script is orphaned.
    }
  };
  hello();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") hello();
  });

  const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
  const push = (x, y, kind) => {
    if (!port) return;
    const { width, height } = viewport();
    if (!width || !height) return;
    queue.push({ at: Date.now(), x: x / width, y: y / height, kind });
  };

  const flush = () => {
    if (!port || queue.length === 0) return;
    try {
      port.postMessage({ type: "events", events: queue, viewport: viewport() });
    } catch {
      stop();
    }
    queue = [];
  };

  /** Where typing is happening: the caret if we can find it, else the focused field. */
  const typingPoint = () => {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width || rect.height || rect.left || rect.top) return { x: rect.left, y: rect.top + rect.height / 2 };
    }
    const active = document.activeElement;
    if (active && active !== document.body) {
      const rect = active.getBoundingClientRect();
      // Inputs: aim near where text grows, not the far end of a wide field.
      return { x: rect.left + Math.min(rect.width / 2, 240), y: rect.top + rect.height / 2 };
    }
    return null;
  };

  const onMove = (event) => {
    const now = performance.now();
    if (now - lastMove < MOVE_INTERVAL_MS) return;
    lastMove = now;
    push(event.clientX, event.clientY, KIND.move);
  };
  const onDown = (event) => push(event.clientX, event.clientY, KIND.down);
  const onKey = (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey) return;
    const point = typingPoint();
    if (point) push(point.x, point.y, KIND.key);
  };
  const onScroll = () => push(window.innerWidth / 2, window.innerHeight / 2, KIND.scroll);
  const onLeave = (event) => {
    if (!event.relatedTarget) push(event.clientX, event.clientY, KIND.hide);
  };

  const start = () => {
    if (port) return;
    try {
      port = chrome.runtime.connect({ name: `pointer:${token}` });
    } catch {
      return;
    }
    port.onDisconnect.addListener(stop);
    const options = { capture: true, passive: true };
    window.addEventListener("pointermove", onMove, options);
    window.addEventListener("pointerdown", onDown, options);
    window.addEventListener("keydown", onKey, options);
    window.addEventListener("scroll", onScroll, options);
    document.addEventListener("pointerout", onLeave, options);
    flushTimer = window.setInterval(flush, FLUSH_MS);
  };

  function stop() {
    window.clearInterval(flushTimer);
    const options = { capture: true };
    window.removeEventListener("pointermove", onMove, options);
    window.removeEventListener("pointerdown", onDown, options);
    window.removeEventListener("keydown", onKey, options);
    window.removeEventListener("scroll", onScroll, options);
    document.removeEventListener("pointerout", onLeave, options);
    if (port) {
      flush();
      try {
        port.disconnect();
      } catch {
        // already gone
      }
    }
    port = null;
    queue = [];
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.token !== token) return;
    if (message.type === "tracker:start") start();
    if (message.type === "tracker:stop") stop();
  });
})();
