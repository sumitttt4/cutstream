import { describe, expect, it } from "vitest";
import { buildCursorPath, cursorAt, ripplesAt } from "@/lib/zoom/cursor-path";
import { POINTER_KIND, buildPointerTrack, decodeSamples, type PointerSample } from "@/lib/zoom/pointer-track";
import { DEFAULT_ZOOM, activeSegments, cameraAt, planZooms, viewRect } from "@/lib/zoom/zoom-planner";

const click = (t: number, x = 0.8, y = 0.2): PointerSample => ({ t, x, y, kind: POINTER_KIND.down });
const key = (t: number, x = 0.3, y = 0.7): PointerSample => ({ t, x, y, kind: POINTER_KIND.key });
const move = (t: number, x: number, y: number): PointerSample => ({ t, x, y, kind: POINTER_KIND.move });

describe("buildPointerTrack", () => {
  it("aligns to the take, drops events outside it, sorts and round-trips", () => {
    const epoch = 1_000_000;
    const track = buildPointerTrack(
      [
        { at: epoch + 2000, x: 0.5, y: 0.5, kind: POINTER_KIND.down },
        { at: epoch - 10, x: 0.1, y: 0.1, kind: POINTER_KIND.move },
        { at: epoch + 1000, x: 1.4, y: -1, kind: POINTER_KIND.move },
        { at: epoch + 99_000, x: 0.5, y: 0.5, kind: POINTER_KIND.move },
      ],
      epoch,
      10,
      { width: 1280, height: 720 },
    );
    expect(decodeSamples(track)).toEqual([
      { t: 1, x: 1, y: 0, kind: POINTER_KIND.move },
      { t: 2, x: 0.5, y: 0.5, kind: POINTER_KIND.down },
    ]);
  });

  it("is null without usable events", () => {
    expect(buildPointerTrack([], 0, 10, { width: 1, height: 1 })).toBeNull();
  });
});

describe("planZooms", () => {
  it("groups nearby activity into one zoom with lead-in and hold", () => {
    const segments = planZooms([click(3), click(4), key(5)], 30);
    expect(segments).toHaveLength(1);
    expect(segments[0].start).toBeCloseTo(2.5);
    expect(segments[0].end).toBeCloseTo(6.6);
    expect(segments[0].focus.length).toBe(2); // two clicks at the same spot collapse
  });

  it("starts a new zoom after a quiet gap and ignores plain moves", () => {
    const segments = planZooms([click(2), move(4, 0.1, 0.1), click(10)], 30);
    expect(segments.map((s) => s.id)).toEqual(["zoom:15", "zoom:95"]);
  });

  it("stays inside the take", () => {
    const segments = planZooms([click(0.1), click(9.9)], 10);
    expect(segments[0].start).toBe(0);
    expect(segments[segments.length - 1].end).toBe(10);
  });

  it("respects removed segments and the off switch", () => {
    const segments = planZooms([click(2), click(10)], 30);
    expect(activeSegments(segments, { ...DEFAULT_ZOOM, disabledIds: ["zoom:15"] }).map((s) => s.id)).toEqual([
      "zoom:95",
    ]);
    expect(activeSegments(segments, { ...DEFAULT_ZOOM, enabled: false })).toEqual([]);
  });
});

describe("cameraAt", () => {
  const segments = planZooms([click(3, 0.8, 0.2), click(4.5, 0.2, 0.8)], 30);

  it("is the full frame outside zooms", () => {
    expect(cameraAt(segments, 0.5, 2)).toEqual({ scale: 1, cx: 0.5, cy: 0.5 });
  });

  it("eases in, holds at the chosen scale on the focus, and pans to the next click", () => {
    const mid = cameraAt(segments, 2.75, 2);
    expect(mid.scale).toBeGreaterThan(1);
    expect(mid.scale).toBeLessThan(2);
    const held = cameraAt(segments, 3.5, 2);
    expect(held).toEqual({ scale: 2, cx: 0.8, cy: 0.2 });
    expect(cameraAt(segments, 4.5, 2)).toEqual({ scale: 2, cx: 0.2, cy: 0.8 });
  });
});

describe("viewRect", () => {
  it("never shows outside the frame", () => {
    expect(viewRect({ scale: 2, cx: 1, cy: 0 }, 1920, 1080)).toEqual({ sx: 960, sy: 0, sw: 960, sh: 540 });
    expect(viewRect({ scale: 1, cx: 0.5, cy: 0.5 }, 100, 50)).toEqual({ sx: 0, sy: 0, sw: 100, sh: 50 });
  });
});

describe("cursor path", () => {
  it("follows moves smoothly, hides before the first sample, and ripples on clicks", () => {
    const path = buildCursorPath([move(1, 0.2, 0.2), move(2, 0.8, 0.8), click(3, 0.8, 0.8)], 5);
    expect(cursorAt(path, 0.5)).toBeNull();
    const early = cursorAt(path, 2.02)!;
    expect(early.x).toBeGreaterThan(0.2);
    expect(early.x).toBeLessThan(0.8); // smoothing: not a jump
    expect(cursorAt(path, 2.8)!.x).toBeCloseTo(0.8, 2);
    expect(ripplesAt(path, 3.2)).toHaveLength(1);
    expect(ripplesAt(path, 4)).toHaveLength(0);
  });
});

describe("camera plan", () => {
  it("is null without pointer data, and renders when zoom is on", async () => {
    const { buildCameraPlan, planRenders, normalisedView } = await import("@/lib/zoom/camera-plan");
    expect(buildCameraPlan(undefined, 10, DEFAULT_ZOOM)).toBeNull();
    const pointer = buildPointerTrack([{ at: 2000, x: 0.9, y: 0.1, kind: POINTER_KIND.down }], 0, 10, {
      width: 1280,
      height: 720,
    })!;
    const plan = buildCameraPlan(pointer, 10, DEFAULT_ZOOM)!;
    expect(plan.segments).toHaveLength(1);
    expect(planRenders(plan)).toBe(true);
    const off = buildCameraPlan(pointer, 10, { ...DEFAULT_ZOOM, enabled: false, cursor: false, keystrokes: false })!;
    expect(planRenders(off)).toBe(false);
    expect(normalisedView({ scale: 2, cx: 0.9, cy: 0.1 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
  });
});
