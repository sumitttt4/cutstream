# CutStream Engineering Rules

- Never mutate raw video bytes during recording; all live edits write to the non-destructive Cut-List (`cuts[]` / `keptSpans[]`).
- Keep audio/video detectors pure and testable: `silence-gate.ts` and `cut-merger.ts` must have zero DOM dependencies.
- Never use `ffmpeg.wasm`; use WebCodecs + `mediabunny` (with `MediaRecorder` fallback).
- Enforce the dark studio UI (Glaze dark solid theme): `#000000` canvas, `#0B0B0C` surface, `#1A1A1A` raised, `rgba(255,255,255,0.08)` hairlines / `0.11` control borders, blue `#4F6BFF` primary (controls, kept media) with warm amber `#FFC43D` secondary (playhead, mark range, silence cuts, loudest audio); timeline hues: lavender `#A78BFA` idle cuts, pink `#F472B6` manual cuts, teal `#2DD4BF` audio lane; waveform colour bands are take-relative quantiles, red `#EF4444` only for the live recording state, 10px control / 14px panel radii, `Manrope` for UI text + `Inter` for all numbers (`font-num`, `tabular-nums`); `Geist Mono` only for code. Motion follows Emil Kowalski's rules: exact-property transitions, strong ease-out curves under 300ms, `scale(0.97)` on press, no animation on keyboard actions, hover gated to fine pointers.
- Run `npm run check` and `npm test` before finishing any phase.
