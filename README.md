# CutStream

A browser-native screen recorder that cuts dead air while you record, zooms in on your clicks and frames the take as a studio launch video. Stop opens a pre-trimmed timeline.

Free: unlimited recordings, auto-cut, the X retake hotkey, captions, webcam bubble, backdrops (generated scenes, shaders and 31 image backdrops, dithered or as photos), window frame, auto-zoom (with the Chrome extension), crop, blur, speed sections, 16:9, 9:16 and 1:1, GIF and unlimited 720p exports with a small "Made with CutStream" corner pill. **Lifetime Pro** (one-time licence key, no account) removes the pill and unlocks 1080p and 4K MP4, 3D tilt on click zooms and your own background images.

- **Capture:** screen + mic (or a one-click Live Demo) recorded untouched with MediaRecorder, chunked every second to the Origin Private File System, so a crashed or reloaded tab can recover the take.
- **Live detection:** AudioWorklet loudness envelope (80 Hz high-pass, 50 ms RMS dBFS) and a 64×36 frame-diff sampler feed a pure hysteresis gate. Silent stretches become `silence` or `idle` (frozen screen) cuts in a non-destructive Cut-List.
- **Recording hotkeys:** **X** cuts the last 5 s, **M** starts/ends a manual cut, **P** pauses and resumes (the paused stretch becomes a cut), **Esc** stops.
- **Review:** skip-cut playback (Auto-Cut vs Raw), waveform timeline (click the top band to restore/re-cut, drag to scrub), live rule sliders that re-cut from the saved envelopes, cut list, and undo/redo. **Space** play, **S** cut here (press twice), **←/→** seek, **Ctrl/⌘ Z** undo, **Shift Ctrl/⌘ Z** redo.
- **Timeline:** Ctrl/⌘ + scroll or pinch to zoom at the cursor, Shift + scroll (or trackpad) to pan, **+ / −** zoom, **\\** fit, **[ / ]** previous/next cut, double-click a clip or cut to frame it, drag the overview window (or its edges) to pan/zoom, and Follow keeps the playhead in view. Drag any cut's edge to trim it (snaps to the playhead and other cut edges; hold Shift to place freely); each drag is one undo step and trims are saved with the session. From the keyboard: **E** selects the cut edge nearest the playhead (**Shift+E** switches to the cut's other edge), **Alt/⌥ + ← / →** nudges it one frame (add **Shift** for 0.5 s), **Esc** deselects. The Take lane shows a filmstrip of the recording (dimmed where media was removed).
- **Export:** WebCodecs + mediabunny renders only the kept spans to MP4 (WebM when MP4 codecs are not encodable), with a real-time MediaRecorder fallback. EDL (`cutstream.edl.v1` JSON) download/copy, and the raw take.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page and [/studio](http://localhost:3000/studio) for the app. Use **Live Demo** to stream a scripted coding session (voice, pauses, frozen screen) without a share prompt. **Record** asks for the screen and the microphone.

```bash
npm run check
npm test
npm run build
npm run e2e   # builds, then runs the Playwright end-to-end suite in e2e/
```

## Plans: Free + Lifetime Pro

There are no accounts. Everything runs in the browser and recordings are never uploaded.

- **Free:** everything above, with exports capped at 720p and a small corner pill.
- **Pro:** a one-time licence key sold through [Dodo Payments](https://dodopayments.com) (merchant of record): $9 early-bird for the first 50 buyers, then $15. It removes the pill and unlocks 1080p/4K, 3D tilt and custom backgrounds. The rules live in `src/lib/licence/plan.ts`; the offer copy in `src/lib/licence/offer.ts`.

Keys are activated and rechecked through the app's `/api/licence/*` routes (`/api/verify-license` is an alias of `validate`), which call Dodo Payments' licence API. Keys only count for your Pro product, and the activation ID a browser keeps is signed server-side, so keys from other Dodo products can't unlock Pro. A browser keeps Pro for 14 days offline between checks; refunds disable the key in Dodo Payments, and the next check returns that browser to Free.

### Licence setup

1. In Dodo Payments (start in test mode, `DODO_PAYMENTS_ENVIRONMENT=test_mode`), create a one-time product "CutStream Pro" priced at $9 with **licence keys** turned on and an activation limit of 3. Set `DODO_PRODUCT_ID` to its ID.
2. Set `LICENCE_SIGNING_SECRET` to a long random string (`openssl rand -base64 32`). It never leaves the server.
3. Set `NEXT_PUBLIC_DODO_CHECKOUT_URL` to the payment link `https://checkout.dodopayments.com/buy/<product_id>?quantity=1&redirect_url=<NEXT_PUBLIC_SITE_URL>/upgrade/success`. The redirect carries the new key, which the success page activates at once. Set `NEXT_PUBLIC_DODO_PORTAL_URL` to `https://customer.dodopayments.com/login/<business_id>`.
4. Set `NEXT_PUBLIC_PRO_PRICE_LABEL=$9` and `NEXT_PUBLIC_PRO_REGULAR_PRICE_LABEL=$15`. After the 50th sale, raise the price in Dodo Payments and set the label to `$15` (and clear the regular label).
5. Set `DODO_PAYMENTS_ENVIRONMENT=live_mode` when you go live (and use the live product ID).

Without these, the app still works fully on the free plan and the Pro dialog says purchases open soon.

## Chrome extension

`extension/` is a plain-JS Manifest V3 extension: auto-zoom and a smooth cursor for tab recordings, and a recording HUD (toolbar timer, live cut state, Retake/Pause/Stop and `Alt+Shift+X/P/S` hotkeys). Load it unpacked from `chrome://extensions` (Developer mode → Load unpacked → `extension/`). See [`extension/README.md`](extension/README.md).

## Source licence

The code is published under the [MIT licence](LICENSE). The Pro licence key is a licence to use the hosted app's Pro features, not a restriction on the source.

Contributions are welcome: open an issue or a pull request, and run `npm run check` and `npm test` before you send it. The engineering rules are in [`CLAUDE.md`](CLAUDE.md).

All variables are listed in [`.env.example`](.env.example).
