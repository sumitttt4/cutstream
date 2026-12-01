import type { SceneKind } from "@/lib/backgrounds/scenes";

/** What sits behind the recording in an export. */
export type BackgroundChoice =
  | { kind: "none" }
  | { kind: "scene"; scene: SceneKind; seed: number }
  /** A user image, already dithered and downscaled, as a PNG data URL. */
  | { kind: "upload"; dataUrl: string; name: string };

export const NO_BACKGROUND: BackgroundChoice = { kind: "none" };
