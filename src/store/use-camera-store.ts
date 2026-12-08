"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Whether to record the webcam with the next screen take; remembered in this browser. */
export const useCameraStore = create<{ wanted: boolean; setWanted: (wanted: boolean) => void }>()(
  persist((set) => ({ wanted: false, setWanted: (wanted) => set({ wanted }) }), {
    name: "cutstream-camera",
    version: 1,
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
  }),
);
