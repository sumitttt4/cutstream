# CutStream

Browser-native screen recorder. Phase 1 captures the screen and microphone, or a one-click live demo, into a studio preview. Phase 2 detects silence and frozen screens live and builds a non-destructive Cut-List while you record.

While recording: **X** cuts the last 5 s (retake), **M** starts/ends a manual cut, **Esc** stops. The bar under the preview shows live dBFS and frame-diff meters, Raw / Final / Saved time, and the cut strip.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use **Live Demo** to stream a scripted coding session (voice, pauses, frozen screen) without a share prompt. **Record** asks for the screen and the microphone.

```bash
npm run check
npm test
npm run build
```
