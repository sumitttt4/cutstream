import { describe, expect, it } from "vitest";
import { MediaClock } from "@/lib/capture/media-clock";

describe("MediaClock", () => {
  it("runs with wall time until paused", () => {
    const clock = new MediaClock(1000);
    expect(clock.elapsedSec(3500)).toBe(2.5);
    expect(clock.mediaAt(500)).toBeNull();
  });

  it("freezes while paused and removes the gap after resuming", () => {
    const clock = new MediaClock(0);
    clock.pause(2000);
    expect(clock.paused).toBe(true);
    expect(clock.elapsedSec(5000)).toBe(2);
    expect(clock.mediaAt(3000)).toBeNull();
    clock.resume(6000);
    expect(clock.paused).toBe(false);
    expect(clock.elapsedSec(7000)).toBe(3);
    expect(clock.mediaAt(6000)).toBe(2);
    expect(clock.mediaAt(1500)).toBe(1.5);
  });

  it("handles several pauses and ignores repeated calls", () => {
    const clock = new MediaClock(0);
    clock.pause(1000);
    clock.pause(1500);
    clock.resume(2000);
    clock.resume(9000);
    clock.pause(4000);
    clock.resume(5000);
    expect(clock.spans()).toHaveLength(2);
    // 10 s of wall time minus 1 s + 1 s of pauses.
    expect(clock.elapsedSec(10000)).toBe(8);
  });

  it("maps epoch timestamps through the time origin", () => {
    const clock = new MediaClock(100);
    clock.pause(1100);
    clock.resume(2100);
    const timeOrigin = 1_700_000_000_000;
    expect(clock.mediaAtEpoch(timeOrigin + 2600, timeOrigin)).toBe(1.5);
    expect(clock.mediaAtEpoch(timeOrigin + 1500, timeOrigin)).toBeNull();
  });
});
