import { describe, expect, it } from "vitest";
import { hudState } from "@/lib/capture/hud-state";

const snap = (overrides: Partial<Parameters<typeof hudState>[0]> = {}) => ({
  elapsedSec: 20,
  paused: false,
  manualOpenAt: null,
  cutList: { cuts: [] },
  ...overrides,
});

describe("hudState", () => {
  it("is live with nothing cut", () => {
    expect(hudState(snap())).toEqual({ recording: true, elapsedSec: 20, status: "live", cutSec: 0 });
  });

  it("reports a silence cut that reaches the present", () => {
    const state = hudState(snap({ cutList: { cuts: [{ start: 17, end: 19.8, reason: "silence" }] } }));
    expect(state.status).toBe("silence");
    expect(state.cutSec).toBe(2.8);
  });

  it("goes back to live once the cut is in the past, and sums every cut", () => {
    const state = hudState(
      snap({
        cutList: {
          cuts: [
            { start: 2, end: 4, reason: "idle" },
            { start: 10, end: 15, reason: "retake" },
          ],
        },
      }),
    );
    expect(state.status).toBe("live");
    expect(state.cutSec).toBe(7);
  });

  it("prefers paused, then an open manual cut", () => {
    expect(hudState(snap({ paused: true, manualOpenAt: 3 })).status).toBe("paused");
    expect(hudState(snap({ manualOpenAt: 18 })).status).toBe("manual");
  });
});
