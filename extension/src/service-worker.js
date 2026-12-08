// CutStream service worker: knows which tab owns which capture-handle token,
// starts and stops trackers when the studio asks, and forwards pointer batches
// from the recorded tab to the studio. While the studio records, it also runs
// the recording HUD: a live timer on the toolbar badge (amber while dead air or
// a frozen screen is being cut), Retake, Pause and Stop in the popup, and
// Chrome-wide hotkeys. None of it draws inside the recorded tab, so the HUD
// never ends up in the video.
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

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type === "tracker:hello" && sender.tab?.id !== undefined && typeof message.token === "string") {
    void remember(message.token, sender.tab.id);
  }
  // From the popup: send a HUD command to the recording studio.
  if (message?.type === "hud:command") {
    reply({ sent: sendCommand(message.command) });
  }
});

// Hotkeys (chrome://extensions/shortcuts): work in any tab, so you never leave the take.
chrome.commands.onCommand.addListener((command) => {
  if (command === "retake" || command === "stop" || command === "pause") sendCommand(command);
});

const COMMANDS = ["retake", "stop", "pause"];

/** The studio that is recording right now (the latest to report a running take). */
function recordingStudio() {
  let latest = null;
  for (const studio of studios) {
    if (studio.hud?.recording && (!latest || studio.hudAt > latest.hudAt)) latest = studio;
  }
  return latest;
}

function sendCommand(command) {
  if (!COMMANDS.includes(command)) return false;
  const studio = recordingStudio();
  if (!studio) return false;
  studio.port.postMessage({ type: "command", command });
  // Stop opens the review: bring the studio tab forward.
  if (command === "stop" && studio.tabId !== undefined) {
    void chrome.tabs.update(studio.tabId, { active: true }).catch(() => undefined);
    if (studio.windowId !== undefined) void chrome.windows.update(studio.windowId, { focused: true }).catch(() => undefined);
  }
  return true;
}

const BADGE_COLOR = { live: "#EF4444", silence: "#FFC43D", idle: "#FFC43D", manual: "#F472B6", paused: "#52525B" };
let toastUntil = 0;

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return s >= 600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Shows the take's state on the toolbar badge and keeps it for the popup. */
async function showHud(state) {
  if (state?.recording) {
    if (Date.now() >= toastUntil) {
      await chrome.action.setBadgeText({ text: formatTimer(state.elapsedSec) });
      await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR[state.status] ?? BADGE_COLOR.live });
      await chrome.action.setBadgeTextColor?.({ color: state.status === "silence" || state.status === "idle" ? "#000000" : "#FFFFFF" });
    }
    await chrome.storage.session.set({ hud: state });
  } else {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.storage.session.remove("hud");
  }
}

async function showToast(text) {
  const short = /-\s*(\d+)\s*s/.exec(text);
  toastUntil = Date.now() + 1200;
  await chrome.action.setBadgeText({ text: short ? `-${short[1]}s` : "✓" });
  await chrome.action.setBadgeBackgroundColor({ color: "#4F6BFF" });
  await chrome.action.setBadgeTextColor?.({ color: "#FFFFFF" });
  await chrome.storage.session.set({ toast: { text, at: Date.now() } });
}

/** Open studio ports, and which token each is listening to. */
const studios = new Set();
const pointerPorts = new Map(); // token → tracker port

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "studio") {
    const studio = {
      port,
      token: null,
      tabId: port.sender?.tab?.id,
      windowId: port.sender?.tab?.windowId,
      hud: null,
      hudAt: 0,
    };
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
      } else if (message.type === "hud") {
        studio.hud = message.state;
        studio.hudAt = Date.now();
        if (!message.state?.recording && recordingStudio()) return;
        await showHud(message.state);
      } else if (message.type === "hud-toast" && typeof message.text === "string") {
        await showToast(message.text);
      }
    });
    port.onDisconnect.addListener(() => {
      void stopTracking(studio);
      studios.delete(studio);
      // A studio tab closed mid-take: clear the badge unless another is recording.
      if (studio.hud?.recording && !recordingStudio()) void showHud(null);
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
