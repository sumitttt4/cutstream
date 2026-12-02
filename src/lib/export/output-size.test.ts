import { describe, expect, it } from "vitest";
import { cappedSize } from "@/lib/export/output-size";

describe("cappedSize", () => {
  it("scales down to the cap, keeping aspect ratio and even sizes", () => {
    expect(cappedSize(1920, 1080, 720)).toEqual({ width: 1280, height: 720 });
    expect(cappedSize(2560, 1600, 720)).toEqual({ width: 1152, height: 720 });
    expect(cappedSize(1366, 768, 720)).toEqual({ width: 1280, height: 720 });
  });

  it("never upscales and evens odd sources", () => {
    expect(cappedSize(1280, 720, 720)).toEqual({ width: 1280, height: 720 });
    expect(cappedSize(853, 481, 720)).toEqual({ width: 854, height: 482 });
    expect(cappedSize(3840, 2160, null)).toEqual({ width: 3840, height: 2160 });
  });
});
