# CutStream Engineering Rules

- Never mutate raw video bytes during recording; all live edits write to the non-destructive Cut-List (`cuts[]` / `keptSpans[]`).
- Keep audio/video detectors pure and testable: `silence-gate.ts` and `cut-merger.ts` must have zero DOM dependencies.
- Never use `ffmpeg.wasm`; use WebCodecs + `mediabunny` (with `MediaRecorder` fallback).
- Enforce minimalist dark studio UI: `#0A0A0A` canvas, `#111112` surface, `rgba(255,255,255,0.08)` hairline borders, single `#EF4444` accent, `Instrument Sans` + `IBM Plex Mono` (`tabular-nums`).
- Run `npm run check` and `npm test` before finishing any phase.
