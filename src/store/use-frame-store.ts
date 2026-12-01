"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { SceneKind } from "@/lib/backgrounds/scenes";
import { NO_BACKGROUND, type BackgroundChoice } from "@/lib/backgrounds/types";
import { DEFAULT_FRAME, type FrameStyle } from "@/lib/export/frame-layout";

interface FrameState {
  background: BackgroundChoice;
  style: FrameStyle;
  /** The last upload, kept so switching to a scene and back does not lose it. */
  upload: Extract<BackgroundChoice, { kind: "upload" }> | null;
  setBackground: (background: BackgroundChoice) => void;
  pickScene: (scene: SceneKind) => void;
  shuffle: () => void;
  setUpload: (dataUrl: string, name: string) => void;
  setStyle: (style: Partial<FrameStyle>) => void;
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

const randomSeed = () => 1 + Math.floor(Math.random() * 9999);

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
      shuffle: () => {
        const current = get().background;
        if (current.kind === "scene") set({ background: { ...current, seed: randomSeed() } });
      },
      setUpload: (dataUrl, name) => {
        const upload = { kind: "upload" as const, dataUrl, name };
        set({ upload, background: upload });
      },
      setStyle: (style) => set({ style: { ...get().style, ...style } }),
    }),
    { name: "cutstream-frame", version: 1, storage: createJSONStorage(() => safeStorage) },
  ),
);
