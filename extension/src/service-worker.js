// CutStream service worker: knows which tab owns which capture-handle token,
// starts and stops trackers when the studio asks, and forwards pointer batches
// from the recorded tab to the studio.
import { DEFAULT_STUDIO_URL, HANDLE_PREFIX } from "./protocol.js";

/** token → tabId, kept in session storage so a restarted worker still knows. */
async function tabFor(token) {
  const { tabs = {} } = await chrome.storage.session.get("tabs");
  return tabs[token];
}

async function remember(token, tabId) {
  const { tabs = {} } = await chrome.storage.session.get("tabs");
  for (const [key, value] of Object.entries(tabs)) if (value === tabId) delete tabs[key];
  tabs[token] = tabId;
  await chrome.storage.session.set({ tabs });
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "tracker:hello" && sender.tab?.id !== undefined && typeof message.token === "string") {
    void remember(message.token, sender.tab.id);
  }
});

/** Open studio ports, and which token each is listening to. */
const studios = new Set();
const pointerPorts = new Map(); // token → tracker port

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "studio") {
    const studio = { port, token: null };
    studios.add(studio);
    port.onMessage.addListener(async (message) => {
      if (message.type === "subscribe") {
        await stopTracking(studio);
        const handle = String(message.handle);
        if (!handle.startsWith(HANDLE_PREFIX)) return port.postMessage({ type: "unknown-tab" });
        const token = handle.slice(HANDLE_PREFIX.length);
        const tabId = await tabFor(token);
        if (tabId === undefined) return port.postMessage({ type: "unknown-tab" });
        studio.token = token;
        await chrome.tabs.sendMessage(tabId, { type: "tracker:start", token }).catch(() => undefined);
        port.postMessage({ type: "tracking", handle });
      } else if (message.type === "unsubscribe") {
        await stopTracking(studio);
      }
    });
    port.onDisconnect.addListener(() => {
      void stopTracking(studio);
      studios.delete(studio);
    });
    return;
  }

  if (port.name.startsWith("pointer:")) {
    const token = port.name.slice("pointer:".length);
    pointerPorts.set(token, port);
    port.onMessage.addListener((message) => {
      for (const studio of studios) {
        if (studio.token === token) studio.port.postMessage({ type: "events", events: message.events, viewport: message.viewport });
      }
    });
    port.onDisconnect.addListener(() => {
      if (pointerPorts.get(token) === port) pointerPorts.delete(token);
    });
  }
});

async function stopTracking(studio) {
  const token = studio.token;
  studio.token = null;
  if (!token) return;
  const stillWanted = [...studios].some((other) => other !== studio && other.token === token);
  if (stillWanted) return;
  const tabId = await tabFor(token);
  if (tabId !== undefined) await chrome.tabs.sendMessage(tabId, { type: "tracker:stop", token }).catch(() => undefined);
}

// Tabs that were open before install don't have the tracker yet: add it.
chrome.runtime.onInstalled.addListener(async (details) => {
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  for (const tab of tabs) {
    if (tab.id === undefined || tab.discarded) continue;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/tracker.js"] }).catch(() => undefined);
  }
  const bridgeMatches = chrome.runtime.getManifest().content_scripts?.[1]?.matches ?? [];
  for (const tab of await chrome.tabs.query({ url: bridgeMatches })) {
    if (tab.id === undefined || tab.discarded) continue;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/bridge.js"] }).catch(() => undefined);
  }
  if (details.reason === "install") {
    const { studioUrl = DEFAULT_STUDIO_URL } = await chrome.storage.sync.get("studioUrl");
    await chrome.tabs.create({ url: `${studioUrl}?extension=installed` });
  }
});
