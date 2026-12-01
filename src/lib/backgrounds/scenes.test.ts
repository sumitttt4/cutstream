import { describe, expect, it } from "vitest";
import { SCENES, renderScene, sceneTone } from "@/lib/backgrounds/scenes";

describe("scenes", () => {
  it.each(SCENES.map((scene) => scene.kind))("%s stays in range and is deterministic", (kind) => {
    const a = sceneTone(kind, 64, 36, 7);
    const b = sceneTone(kind, 64, 36, 7);
    expect(a).toEqual(b);
    for (const t of a) {
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(1);
    }
  });

  it.each(SCENES.map((scene) => scene.kind))("%s has real contrast (not a flat fill)", (kind) => {
    const tone = sceneTone(kind, 96, 54, 3);
    const min = Math.min(...tone);
    const max = Math.max(...tone);
    expect(max - min).toBeGreaterThan(0.35);
  });

  it("changes with the seed", () => {
    expect(sceneTone("mountains", 64, 36, 1)).not.toEqual(sceneTone("mountains", 64, 36, 2));
  });

  it("renders opaque RGBA in the scene's palette size", () => {
    const pixels = renderScene("ocean", 32, 18, 5);
    expect(pixels).toHaveLength(32 * 18 * 4);
    const colours = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) colours.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`);
    expect(colours.size).toBeGreaterThan(1);
    expect(colours.size).toBeLessThanOrEqual(5);
  });
});
