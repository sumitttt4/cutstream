import { describe, expect, it } from "vitest";
import { SHADER_SCENES, seedFrame, seedVariation, shaderSceneSpec } from "@/lib/backgrounds/shader-scenes";

describe("shader scenes", () => {
  it("have unique kinds and labels", () => {
    expect(new Set(SHADER_SCENES.map((s) => s.kind)).size).toBe(SHADER_SCENES.length);
    expect(new Set(SHADER_SCENES.map((s) => s.label)).size).toBe(SHADER_SCENES.length);
  });

  it.each(SHADER_SCENES.map((s) => s.kind))("%s gives finite numbers and hex colours for any seed", (kind) => {
    for (const v of [0, 0.5, 0.999]) {
      for (const value of Object.values(shaderSceneSpec(kind).params(v))) {
        if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
        else for (const color of [value].flat()) expect(color).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
      }
    }
  });

  it("derives a stable variation and frame from a seed", () => {
    expect(seedVariation(42)).toBe(seedVariation(42));
    expect(seedVariation(42)).not.toBe(seedVariation(43));
    expect(seedVariation(42)).toBeGreaterThanOrEqual(0);
    expect(seedVariation(42)).toBeLessThan(1);
    expect(seedFrame(42)).toBe(seedFrame(42));
  });
});
