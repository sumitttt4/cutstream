# CutStream

Browser-native screen recorder that cuts dead air while you record. Stop opens a pre-trimmed timeline.

- **Capture:** screen + mic (or a one-click Live Demo) recorded untouched with MediaRecorder, chunked every second to the Origin Private File System, so a crashed or reloaded tab can recover the take.
- **Live detection:** AudioWorklet loudness envelope (80 Hz high-pass, 50 ms RMS dBFS) and a 64×36 frame-diff sampler feed a pure hysteresis gate. Silent stretches become `silence` or `idle` (frozen screen) cuts in a non-destructive Cut-List.
- **Recording hotkeys:** **X** cuts the last 5 s, **M** starts/ends a manual cut, **Esc** stops.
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

## Plans: Free + Lifetime Pro

Recording, review and editing are always free and need no account. Exports are metered:

- **Free:** 3 trimmed-video exports per account, at up to 720p. EDL and raw-take downloads stay free.
- **Pro · Lifetime:** one payment (via [Polar](https://polar.sh), merchant of record) for unlimited exports at full resolution.

The quota is enforced on the server (Better Auth sessions + Postgres), so it can't be reset from the browser. Rendering still happens locally.

Billing is off unless `NEXT_PUBLIC_BILLING_ENABLED=true`; without it the app runs as a free, account-less tool (handy for local development).

### SaaS setup

1. **Database:** create a Postgres database on [Neon](https://neon.tech) and set `DATABASE_URL`, then create the tables:

   ```bash
   npm run db:migrate
   ```

2. **Auth:** set `BETTER_AUTH_SECRET` (any long random string) and `BETTER_AUTH_URL` (the public app URL). Create OAuth apps with these callback URLs:
   - Google: `<BETTER_AUTH_URL>/api/auth/callback/google` → `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
   - GitHub: `<BETTER_AUTH_URL>/api/auth/callback/github` → `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`
3. **Polar** (start in the sandbox, `POLAR_SERVER=sandbox`):
   - Create a one-time product "CutStream Pro — Lifetime" and set `POLAR_PRO_PRODUCT_ID`.
   - Create an organization access token → `POLAR_ACCESS_TOKEN`.
   - Add a webhook to `<BETTER_AUTH_URL>/api/auth/polar/webhooks` for `order.paid` and `order.refunded` → `POLAR_WEBHOOK_SECRET`.
4. Set `NEXT_PUBLIC_BILLING_ENABLED=true` and `NEXT_PUBLIC_PRO_PRICE_LABEL` (e.g. `$69`; the actual charge comes from Polar).

All variables are listed in [`.env.example`](.env.example). After changing the schema in `src/lib/server/db/schema.ts`, run `npm run db:generate` to create a migration.
