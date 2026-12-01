import { describe, expect, it } from "vitest";
import { FREE_EXPORTS, FREE_MAX_HEIGHT, cappedSize, exportAllowance } from "@/lib/billing/quota";

describe("exportAllowance", () => {
  it("gives free accounts 3 exports in total at 720p", () => {
    expect(FREE_EXPORTS).toBe(3);
    expect(exportAllowance("free", 0)).toEqual({ allowed: true, remaining: 3, maxHeight: FREE_MAX_HEIGHT });
    expect(exportAllowance("free", 2)).toEqual({ allowed: true, remaining: 1, maxHeight: 720 });
    expect(exportAllowance("free", 3)).toEqual({ allowed: false, remaining: 0, maxHeight: 720 });
    expect(exportAllowance("free", 9).remaining).toBe(0);
  });

  it("is unlimited at source resolution for lifetime", () => {
    expect(exportAllowance("lifetime", 500)).toEqual({ allowed: true, remaining: null, maxHeight: null });
  });

  it("treats odd usage counts defensively", () => {
    expect(exportAllowance("free", -4).remaining).toBe(3);
    expect(exportAllowance("free", 1.7).remaining).toBe(2);
  });
});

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
