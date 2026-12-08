import { DEFAULT_STUDIO_URL } from "./src/protocol.js";

const status = document.getElementById("status");
const input = document.getElementById("studio-url");
document.getElementById("version").textContent = `v${chrome.runtime.getManifest().version}`;

const studioUrl = async () => (await chrome.storage.sync.get("studioUrl")).studioUrl || DEFAULT_STUDIO_URL;

async function showStatus() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ?? "";
  if (/^https?:/.test(url)) {
    status.textContent = "This tab is ready for auto-zoom.";
    status.dataset.tone = "ok";
  } else {
    status.textContent = "Chrome's own pages (like settings) can't be tracked. Open a website to record it.";
    delete status.dataset.tone;
  }
}

document.getElementById("open").addEventListener("click", async () => {
  const url = await studioUrl();
  const [existing] = await chrome.tabs.query({ url: `${new URL(url).origin}/*` });
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
  window.close();
});

document.getElementById("url-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const url = new URL(input.value);
    await chrome.storage.sync.set({ studioUrl: url.href });
    status.textContent = "Saved. Auto-zoom works on cutstream.app and localhost; other domains need adding to manifest.json.";
    delete status.dataset.tone;
  } catch {
    status.textContent = "That isn't a valid address.";
  }
});

// Recording HUD: the studio reports its take through the service worker.
const hud = document.getElementById("hud");
const STATUS_TEXT = {
  live: "Recording",
  silence: "Cutting dead air",
  idle: "Trimming idle screen",
  manual: "Manual cut open",
  paused: "Paused",
};
const formatTimer = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
};

function renderHud(state) {
  hud.hidden = !state?.recording;
  document.body.toggleAttribute("data-recording", Boolean(state?.recording));
  if (!state?.recording) return;
  document.getElementById("hud-timer").textContent = formatTimer(state.elapsedSec);
  const chip = document.getElementById("hud-status");
  chip.textContent = STATUS_TEXT[state.status] ?? "Recording";
  chip.dataset.status = state.status;
  document.getElementById("hud-cut").textContent =
    state.cutSec > 0 ? `${state.cutSec.toFixed(1)} s cut so far` : "Nothing cut yet";
  document.getElementById("hud-pause").textContent = state.status === "paused" ? "Resume" : "Pause";
}

for (const button of hud.querySelectorAll("button[data-command]")) {
  button.addEventListener("click", async () => {
    const command = button.dataset.command;
    const { sent } = (await chrome.runtime.sendMessage({ type: "hud:command", command }).catch(() => null)) ?? {};
    if (!sent) {
      status.textContent = "The studio isn't recording any more.";
      delete status.dataset.tone;
    } else if (command === "stop") window.close();
  });
}

chrome.storage.session.onChanged.addListener((changes) => {
  if ("hud" in changes) renderHud(changes.hud.newValue);
});
renderHud((await chrome.storage.session.get("hud")).hud);

input.value = await studioUrl();
void showStatus();
