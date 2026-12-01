import { describe, expect, it } from "vitest";
import { segmentAt, activeSeconds } from "@/lib/capture/demo-script";
import { formatElapsed } from "@/lib/format-elapsed";

describe("formatElapsed", () => {
  it("formats minutes, seconds, and tenths", () => {
    expect(formatElapsed(0)).toBe("00:00.0");
    expect(formatElapsed(12_500)).toBe("00:12.5");
    expect(formatElapsed(65_000)).toBe("01:05.0");
  });
});

describe("demo script", () => {
  it("alternates speech, pauses, and frozen idle", () => {
    expect(segmentAt(1)).toBe("speak");
    expect(segmentAt(3.6)).toBe("pause");
    expect(segmentAt(5)).toBe("pause");
    expect(segmentAt(8)).toBe("idle");
    expect(segmentAt(12)).toBe("speak");
    expect(segmentAt(17)).toBe("speak");
    expect(segmentAt(20)).toBe("idle");
    expect(segmentAt(23)).toBe("pause");
    expect(segmentAt(24)).toBe("speak");
  });

  it("does not advance active time while the screen is idle", () => {
    const beforeIdle = activeSeconds(6.4);
    expect(activeSeconds(10.4)).toBeCloseTo(beforeIdle, 5);
    expect(activeSeconds(10.5)).toBeGreaterThan(beforeIdle);
  });
});
