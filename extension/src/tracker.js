// CutStream tracker: runs in every tab's top frame. It does nothing until the
// CutStream studio records this tab; then it streams pointer position, clicks,
// *where* typing happens (never which keys) and keyboard shortcuts that use
// Ctrl or Cmd (like Cmd+S), so the studio can auto-zoom and show shortcuts.
// Plain keys, Shift-only keys and anything in a password field are never sent.
(() => {
  if (window.top !== window || window.__cutstreamTracker) return;
  window.__cutstreamTracker = true;

  const KIND = { move: 0, down: 1, key: 2, scroll: 3, hide: 4, shortcut: 5 };
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const NAMED = {
    Enter: "↵",
    NumpadEnter: "↵",
    Escape: "Esc",
    Tab: "Tab",
    Backspace: "⌫",
    Delete: "Del",
    Space: "Space",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Slash: "/",
    Backslash: "\\",
    Comma: ",",
    Period: ".",
    Semicolon: ";",
    Quote: "'",
    BracketLeft: "[",
    BracketRight: "]",
    Minus: "-",
    Equal: "=",
    Backquote: "`",
  };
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
  const push = (x, y, kind, label) => {
    if (!port) return;
    const { width, height } = viewport();
    if (!width || !height) return;
    const event = { at: Date.now(), x: x / width, y: y / height, kind };
    if (label) event.label = label;
    queue.push(event);
  };

  const isPassword = (element) => element instanceof HTMLInputElement && element.type === "password";

  /**
   * A label for a shortcut combo ("⌘⇧P", "Ctrl+S"), or null. Only combos with
   * Ctrl or Cmd count: those don't type text. Keys are named by their physical
   * position (event.code), never by the character they would produce.
   */
  const shortcutLabel = (event) => {
    if (!(event.ctrlKey || event.metaKey)) return null;
    // AltGr (reported as Ctrl+Alt on Windows) types characters on many layouts.
    if (event.getModifierState?.("AltGraph")) return null;
    if (isPassword(event.target) || isPassword(document.activeElement)) return null;
    const code = event.code || "";
    let key = null;
    if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
    else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
    else if (/^F([1-9]|1[0-2])$/.test(code)) key = code;
    else key = NAMED[code] ?? null;
    if (!key) return null;
    if (IS_MAC) {
      const mods = `${event.ctrlKey ? "⌃" : ""}${event.altKey ? "⌥" : ""}${event.shiftKey ? "⇧" : ""}${event.metaKey ? "⌘" : ""}`;
      return `${mods}${key}`;
    }
    const mods = [event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift", event.metaKey && "Win"];
    return `${mods.filter(Boolean).join("+")}+${key}`;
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
    if (event.repeat) return;
    if (event.metaKey || event.ctrlKey) {
      const label = shortcutLabel(event);
      if (!label) return;
      const point = typingPoint() ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      push(point.x, point.y, KIND.shortcut, label);
      return;
    }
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
