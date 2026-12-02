import type { SessionData, SessionManifest } from "@/lib/types";

/**
 * Crash-safe session storage in the Origin Private File System:
 *
 *   cutstream-sessions/<id>/manifest.json
 *   cutstream-sessions/<id>/chunks/000001.webm …
 *   cutstream-sessions/<id>/audio-envelope.f32
 *   cutstream-sessions/<id>/motion-envelope.f32
 *
 * Media chunks go to disk as they arrive, so long takes never sit in the JS heap
 * and a crashed or reloaded tab can recover everything written so far.
 */
const ROOT = "cutstream-sessions";
const MANIFEST = "manifest.json";
const AUDIO_ENVELOPE = "audio-envelope.f32";
const MOTION_ENVELOPE = "motion-envelope.f32";
const CHUNKS = "chunks";
const CAMERA = "camera";

export interface SessionWriter {
  readonly id: string;
  writeChunk: (index: number, chunk: Blob, extension: string) => Promise<void>;
  readChunk: (index: number, extension: string) => Promise<Blob>;
  writeEnvelopes: (audio: Float32Array, motion: Float32Array) => Promise<void>;
  writeManifest: (manifest: SessionManifest) => Promise<void>;
}

export function opfsAvailable(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.storage?.getDirectory === "function";
}

/** Opens (creating) a session folder, or returns null when OPFS writes are unavailable. */
export async function openSessionWriter(id: string): Promise<SessionWriter | null> {
  if (!opfsAvailable()) return null;
  try {
    const dir = await sessionDir(id, true);
    const chunks = await dir.getDirectoryHandle(CHUNKS, { create: true });
    // Probe once: some browsers expose OPFS but not createWritable on the main thread.
    await writeFile(dir, ".probe", new Uint8Array(0));
    await dir.removeEntry(".probe").catch(() => undefined);

    return {
      id,
      writeChunk: (index, chunk, extension) => writeFile(chunks, chunkName(index, extension), chunk),
      async readChunk(index, extension) {
        const handle = await chunks.getFileHandle(chunkName(index, extension));
        return handle.getFile();
      },
      async writeEnvelopes(audio, motion) {
        await writeFile(dir, AUDIO_ENVELOPE, audio);
        await writeFile(dir, MOTION_ENVELOPE, motion);
      },
      writeManifest: (manifest) => writeFile(dir, MANIFEST, JSON.stringify(manifest)),
    };
  } catch {
    return null;
  }
}

/** Manifests of saved sessions, newest first. Folders without a readable manifest are skipped. */
export async function listSessions(): Promise<SessionManifest[]> {
  const root = await rootDir(false);
  if (!root) return [];
  const manifests: SessionManifest[] = [];
  for await (const [name, handle] of entries(root)) {
    if (handle.kind !== "directory") continue;
    const manifest = await readManifest(handle as FileSystemDirectoryHandle).catch(() => null);
    if (manifest && manifest.id === name) manifests.push(manifest);
  }
  return manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Loads a session's media (disk-backed Files, not copied into memory) and envelopes. */
export async function loadSession(id: string): Promise<SessionData> {
  const dir = await sessionDir(id, false);
  const manifest = await readManifest(dir);
  const chunkDir = await dir.getDirectoryHandle(CHUNKS);

  const files: Array<{ name: string; file: File }> = [];
  for await (const [name, handle] of entries(chunkDir)) {
    if (handle.kind === "file") files.push({ name, file: await (handle as FileSystemFileHandle).getFile() });
  }
  files.sort((a, b) => a.name.localeCompare(b.name));
  if (files.length === 0) throw new Error("This session has no recorded media.");

  const audioEnvelope = await readFloat32(dir, AUDIO_ENVELOPE);
  const motionEnvelope = await readFloat32(dir, MOTION_ENVELOPE);
  const envelopeSec = Math.max(audioEnvelope.length, motionEnvelope.length) * manifest.hopSec;

  return {
    manifest: {
      ...manifest,
      chunkCount: files.length,
      rawDurationSec: Math.max(manifest.rawDurationSec, envelopeSec),
    },
    media: new Blob(
      files.map((entry) => entry.file),
      { type: manifest.mimeType },
    ),
    audioEnvelope,
    motionEnvelope,
    camera: manifest.camera ? await readCameraMedia(dir).catch(() => null) : null,
  };
}

/** Saves the take's separate webcam recording next to the screen media. */
export async function saveCameraMedia(id: string, media: Blob, extension: string): Promise<void> {
  const dir = await sessionDir(id, false);
  await writeFile(dir, `${CAMERA}.${extension}`, media);
}

async function readCameraMedia(dir: FileSystemDirectoryHandle): Promise<Blob | null> {
  for await (const [name, handle] of entries(dir)) {
    if (handle.kind === "file" && name.startsWith(`${CAMERA}.`)) return (handle as FileSystemFileHandle).getFile();
  }
  return null;
}

export async function saveManifest(manifest: SessionManifest): Promise<void> {
  const dir = await sessionDir(manifest.id, false);
  await writeFile(dir, MANIFEST, JSON.stringify(manifest));
}

export async function deleteSession(id: string): Promise<void> {
  const root = await rootDir(false);
  await root?.removeEntry(id, { recursive: true }).catch(() => undefined);
}

/** Keeps the newest `keep` sessions; never deletes `exceptId`. */
export async function pruneSessions(keep: number, exceptId?: string): Promise<void> {
  const sessions = await listSessions().catch(() => []);
  const stale = sessions.filter((manifest) => manifest.id !== exceptId).slice(Math.max(0, keep));
  await Promise.all(stale.map((manifest) => deleteSession(manifest.id)));
}

function chunkName(index: number, extension: string): string {
  return `${String(index).padStart(6, "0")}.${extension}`;
}

async function rootDir(create: boolean): Promise<FileSystemDirectoryHandle | null> {
  if (!opfsAvailable()) return null;
  try {
    const origin = await navigator.storage.getDirectory();
    return await origin.getDirectoryHandle(ROOT, { create });
  } catch {
    return null;
  }
}

async function sessionDir(id: string, create: boolean): Promise<FileSystemDirectoryHandle> {
  const root = await rootDir(create);
  if (!root) throw new Error("Session storage is not available in this browser.");
  return root.getDirectoryHandle(id, { create });
}

async function readManifest(dir: FileSystemDirectoryHandle): Promise<SessionManifest> {
  const file = await (await dir.getFileHandle(MANIFEST)).getFile();
  const manifest = JSON.parse(await file.text()) as SessionManifest;
  if (manifest.version !== 1 || typeof manifest.id !== "string") {
    throw new Error("Unknown session manifest.");
  }
  return manifest;
}

async function readFloat32(dir: FileSystemDirectoryHandle, name: string): Promise<Float32Array> {
  try {
    const file = await (await dir.getFileHandle(name)).getFile();
    const buffer = await file.arrayBuffer();
    return new Float32Array(buffer, 0, Math.floor(buffer.byteLength / 4));
  } catch {
    return new Float32Array(0);
  }
}

async function writeFile(
  dir: FileSystemDirectoryHandle,
  name: string,
  data: Blob | string | Float32Array | Uint8Array,
): Promise<void> {
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(data as FileSystemWriteChunkType);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
}

type DirectoryEntries = AsyncIterable<[string, FileSystemHandle]>;

function entries(dir: FileSystemDirectoryHandle): DirectoryEntries {
  return (dir as unknown as { entries: () => DirectoryEntries }).entries();
}
