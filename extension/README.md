# CutStream browser extension

Adds **auto-zoom on clicks and typing** and a **smooth cursor** to Chrome tabs recorded in the CutStream studio, plus a **recording HUD** you can use from any tab. Recording, editing and export still happen in the studio; the extension only tells the studio where the pointer is in the tab being recorded, which a web page can't see on its own, and relays HUD buttons and hotkeys back to it.

## Recording HUD

While the studio records (any source, not only tabs), the extension shows:

- **Toolbar badge:** the take's timer. Red while recording, amber while dead air or a frozen screen is being cut, pink while a manual cut is open, grey when paused. It flashes `-5s` after a retake.
- **Popup:** timer, what's being cut right now, seconds cut so far, and **Retake −5 s**, **Pause/Resume** and **Stop** buttons. Stop brings the studio tab forward on the review.
- **Hotkeys, in any tab:** `Alt+Shift+X` retake, `Alt+Shift+P` pause, `Alt+Shift+S` stop. Change them at `chrome://extensions/shortcuts`. In the studio tab itself, plain **X**, **M** and **Esc** still work.

The HUD deliberately draws nothing inside web pages: a tab recording captures everything on the page, so an in-page overlay would end up in your video.

## How it fits together

```
recorded tab                    extension service worker              studio tab
┌──────────────┐  port         ┌───────────────────────┐  port        ┌──────────────┐
│ tracker.js   │ ───events───▶ │ token → tab map       │ ───events──▶ │ bridge.js    │
│ capture      │ ◀──start/stop─│ routes events to the  │ ◀─subscribe─ │ postMessage  │
│ handle       │               │ studio that asked     │              │ ↕ studio app │
└──────────────┘               └───────────────────────┘              └──────────────┘
```

1. `tracker.js` runs in every page's top frame. It sets a [capture handle](https://developer.chrome.com/docs/web-platform/capture-handle) `cutstream:<token>` and tells the service worker its token. It sends nothing until asked.
2. When you share a tab in the studio, the studio reads that handle from the video track and asks (through `bridge.js`) for that tab's events.
3. The tracker streams pointer moves (about 30 per second), clicks, **where** typing happens (caret position, never which keys) and scrolls, in viewport-relative coordinates with wall-clock timestamps. Keyboard shortcuts that include Ctrl or Cmd are sent as a label such as `⌘S` or `Ctrl+Shift+P`, named by the key's position, so the studio can show them; plain keys, Shift-only keys, AltGr and anything typed in a password field are never sent.
4. On stop, the studio aligns events to the take and saves them with it. Auto-zoom and the cursor are computed from them in review and export (`src/lib/zoom/`).

Whole-screen and window shares get no pointer data: the extension can only see inside browser tabs.

## Develop

1. `chrome://extensions` → enable Developer mode → **Load unpacked** → choose this `extension/` folder.
2. Run the app (`npm run dev`) and open `http://localhost:3000/studio`. The bridge runs on `localhost`, `127.0.0.1` and `cutstream.app`. For another domain, add it to the second `content_scripts.matches` in `manifest.json`.
3. Record your screen, pick a **Chrome tab**, click and type in it, then stop.

## Publish

Zip the folder's contents (not the folder itself) and upload to the Chrome Web Store:

```bash
cd extension && zip -r ../cutstream-extension.zip . -x README.md
```

Then set `NEXT_PUBLIC_EXTENSION_URL` in the app to the store listing so the studio can link to it.

Permissions, and why:
- `<all_urls>` host access and content scripts: the tracker must run in whatever tab you choose to record.
- `scripting` and `tabs`: add the tracker to tabs that were already open when the extension was installed, and find the studio tab from the popup.
- `storage`: remember which token belongs to which tab across service-worker restarts, the studio address, and the HUD state the popup shows.
- `commands` (manifest key, no permission prompt): the retake, pause and stop hotkeys.
