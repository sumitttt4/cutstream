export interface CaptureResourceSnapshot {
  audioContexts: number;
  liveTracks: number;
}

const listeners = new Set<() => void>();
const watchedTracks = new WeakSet<MediaStreamTrack>();
const releasedTracks = new WeakSet<MediaStreamTrack>();
const trackTimers = new Map<MediaStreamTrack, number>();

let audioContexts = 0;
let liveTracks = 0;
let snapshot: CaptureResourceSnapshot = { audioContexts: 0, liveTracks: 0 };

export function watchAudioContext(context: AudioContext): void {
  if (context.state === "closed") return;
  audioContexts += 1;
  publish();

  const onState = () => {
    if (context.state !== "closed") return;
    context.removeEventListener("statechange", onState);
    audioContexts = Math.max(0, audioContexts - 1);
    publish();
  };

  context.addEventListener("statechange", onState);
}

export function watchTrack(track: MediaStreamTrack): void {
  if (watchedTracks.has(track) || track.readyState === "ended") return;
  watchedTracks.add(track);
  liveTracks += 1;
  publish();

  // Canvas and display tracks often flip readyState without dispatching "ended".
  track.addEventListener("ended", () => settleTrack(track));
  const timer = window.setInterval(() => {
    if (track.readyState === "ended") settleTrack(track);
  }, 200);
  trackTimers.set(track, timer);
}

export function releaseTrack(track: MediaStreamTrack): void {
  settleTrack(track);
}

function settleTrack(track: MediaStreamTrack): void {
  const timer = trackTimers.get(track);
  if (timer !== undefined) {
    window.clearInterval(timer);
    trackTimers.delete(track);
  }
  if (!watchedTracks.has(track) || releasedTracks.has(track)) return;
  releasedTracks.add(track);
  liveTracks = Math.max(0, liveTracks - 1);
  publish();
}

export function subscribeCaptureResources(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCaptureResourceSnapshot(): CaptureResourceSnapshot {
  return snapshot;
}

function publish(): void {
  snapshot = { audioContexts, liveTracks };
  for (const listener of listeners) listener();
}
