import { describe, expect, it } from "vitest";
import { suggestThresholdDb } from "@/lib/detectors/adaptive-threshold";

describe("suggestThresholdDb", () => {
  it("lands between the noise floor and speech", () => {
    const env = [...Array(60).fill(-60), ...Array(40).fill(-20)];
    const db = suggestThresholdDb(env);
    expect(db).not.toBeNull();
    expect(db!).toBeGreaterThan(-60);
    expect(db!).toBeLessThan(-20);
  });

  it("returns null when there is no contrast or too little data", () => {
    expect(suggestThresholdDb(Array(100).fill(-30))).toBeNull();
    expect(suggestThresholdDb([-60, -20])).toBeNull();
  });

  it("ignores digital silence", () => {
    const env = [...Array(200).fill(-120), ...Array(60).fill(-50), ...Array(40).fill(-18)];
    expect(suggestThresholdDb(env)).toBe(-34);
  });
});
