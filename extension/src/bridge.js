// CutStream bridge: runs on the studio's own pages and relays between the page
// (window.postMessage) and the extension (a runtime port), because a web page
// can't talk to an extension without knowing its ID.
(() => {
  if (window.__cutstreamBridge) return;
  window.__cutstreamBridge = true;
  const PAGE = "cutstream-studio";
  const EXT = "cutstream-extension";
  const version = chrome.runtime.getManifest().version;
  let port = null;

  const toPage = (message) => window.postMessage({ source: EXT, ...message }, window.location.origin);

  const ensurePort = () => {
    if (port) return port;
    port = chrome.runtime.connect({ name: "studio" });
    port.onMessage.addListener((message) => toPage(message));
    port.onDisconnect.addListener(() => {
      port = null;
      toPage({ type: "disconnected" });
    });
    return port;
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== PAGE) return;
    const { type, handle } = event.data;
    if (type === "hello") toPage({ type: "ready", version });
    else if (type === "subscribe" && typeof handle === "string") ensurePort().postMessage({ type: "subscribe", handle });
    else if (type === "unsubscribe") port?.postMessage({ type: "unsubscribe" });
    else if (type === "hud" && event.data.state && typeof event.data.state === "object")
      ensurePort().postMessage({ type: "hud", state: event.data.state });
    else if (type === "hud-toast" && typeof event.data.text === "string")
      ensurePort().postMessage({ type: "hud-toast", text: event.data.text.slice(0, 60) });
  });

  toPage({ type: "ready", version });
})();
