"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { SceneKind } from "@/lib/backgrounds/scenes";
import type { ShaderSceneKind } from "@/lib/backgrounds/shader-scenes";
import { NO_BACKGROUND, type BackgroundChoice } from "@/lib/backgrounds/types";
import { DEFAULT_EXPORT_LAYOUT, type ExportLayout } from "@/lib/export/aspect";
import { DEFAULT_FRAME, type FrameStyle } from "@/lib/export/frame-layout";
import { DEFAULT_GIF, type GifSettings } from "@/lib/export/gif-plan";

interface FrameState {
  background: BackgroundChoice;
  style: FrameStyle;
  /** The last upload, kept so switching to a scene and back does not lose it. */
  upload: Extract<BackgroundChoice, { kind: "upload" }> | null;
  setBackground: (background: BackgroundChoice) => void;
  pickScene: (scene: SceneKind) => void;
  pickShader: (shader: ShaderSceneKind) => void;
  /** Makes a new random generated image and selects it. */
  generate: () => void;
  /** Recently generated seeds, newest first, so a favourite can be picked again. */
  generated: number[];
  shuffle: () => void;
  setUpload: (dataUrl: string, name: string) => void;
  setStyle: (style: Partial<FrameStyle>) => void;
  /** Output shape (original, 16:9, 9:16, 1:1, 4:5) and fit or fill. */
  layout: ExportLayout;
  setLayout: (layout: Partial<ExportLayout>) => void;
  /** GIF frame rate and size. */
  gif: GifSettings;
  setGif: (gif: Partial<GifSettings>) => void;
}

/** Browser storage that never throws (private mode, quota): the choice just isn't remembered. */
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Quota or blocked storage: keep working in memory.
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};

const randomSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000);

/** Export framing (background, padding, corners, shadow); remembered in this browser. */
export const useFrameStore = create<FrameState>()(
  persist(
    (set, get) => ({
      background: NO_BACKGROUND,
      style: DEFAULT_FRAME,
      upload: null,
      setBackground: (background) => set({ background }),
      pickScene: (scene) => {
        const current = get().background;
        set({ background: { kind: "scene", scene, seed: current.kind === "scene" ? current.seed : randomSeed() } });
      },
      pickShader: (shader) => {
        const current = get().background;
        set({ background: { kind: "shader", shader, seed: current.kind === "shader" ? current.seed : randomSeed() } });
      },
      generated: [],
      generate: () => {
        const seed = randomSeed();
        set({ background: { kind: "generated", seed }, generated: [seed, ...get().generated].slice(0, 7) });
      },
      shuffle: () => {
        const current = get().background;
        if (current.kind === "generated") get().generate();
        else if (current.kind === "scene" || current.kind === "shader")
          set({ background: { ...current, seed: randomSeed() } });
      },
      setUpload: (dataUrl, name) => {
        const upload = { kind: "upload" as const, dataUrl, name };
        set({ upload, background: upload });
      },
      setStyle: (style) => set({ style: { ...get().style, ...style } }),
      layout: DEFAULT_EXPORT_LAYOUT,
      setLayout: (layout) => set({ layout: { ...get().layout, ...layout } }),
      gif: DEFAULT_GIF,
      setGif: (gif) => set({ gif: { ...get().gif, ...gif } }),
    }),
    { name: "cutstream-frame", version: 1, storage: createJSONStorage(() => safeStorage) },
  ),
);
