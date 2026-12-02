# CutStream

A free, open-source, browser-native screen recorder that cuts dead air while you record. Stop opens a pre-trimmed timeline.

Every feature is free: auto-cut, captions, webcam bubble, backgrounds, auto-zoom (with the Chrome extension), crop, blur, speed sections, vertical and square formats, GIF and unlimited full-resolution exports. No account, no watermark, no paid tier.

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
```

## Free and open source

CutStream is released under the [MIT licence](LICENSE). There are no accounts and no paid features; everything runs in the browser and recordings are never uploaded.

If CutStream saves you time, you can support it. Set `NEXT_PUBLIC_SPONSOR_URL` (Buy Me a Coffee, Ko-fi or GitHub Sponsors) and a "Buy me a coffee" link appears in the studio header and on the landing page; without it they link to the source code instead. Donations never unlock anything.

Contributions are welcome: open an issue or a pull request, and run `npm run check` and `npm test` before you send it. The engineering rules are in [`CLAUDE.md`](CLAUDE.md).

All variables are listed in [`.env.example`](.env.example).
