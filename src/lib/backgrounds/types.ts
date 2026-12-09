import type { ImageFinish } from "@/lib/backgrounds/image-library";
import type { SceneKind } from "@/lib/backgrounds/scenes";
import type { ShaderSceneKind } from "@/lib/backgrounds/shader-scenes";

/** What sits behind the recording in an export. */
export type BackgroundChoice =
  | { kind: "none" }
  | { kind: "scene"; scene: SceneKind; seed: number }
  /** A Paper Shaders look (paper.design), frozen at a seeded frame. */
  | { kind: "shader"; shader: ShaderSceneKind; seed: number }
  /** Generated art: a random shader, palette and finish from the seed. */
  | { kind: "generated"; seed: number }
  /**
   * A bundled library image (see image-library.ts), dithered or as a photo.
   * The dither look comes from the image id, or from `seed` once shuffled.
   */
  | { kind: "image"; image: string; finish: ImageFinish; seed?: number }
  /** A user image, already dithered and downscaled, as a PNG data URL. */
  | { kind: "upload"; dataUrl: string; name: string };

export const NO_BACKGROUND: BackgroundChoice = { kind: "none" };
