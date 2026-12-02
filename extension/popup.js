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

input.value = await studioUrl();
void showStatus();
