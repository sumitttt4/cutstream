import { describe, expect, it } from "vitest";
import { FRAGMENT_SHADER, SNIP_PERIOD, renderScale, snipAt } from "@/lib/landing/waveform-shader";

describe("snipAt", () => {
  it("runs speak → pause → snip → close → relax within each cycle", () => {
    const at = (u: number) => snipAt(SNIP_PERIOD * 3 + u);
    expect(at(0.5)).toMatchObject({ quiet: 0, flash: 0, pinch: 0 });
    expect(at(1.45).quiet).toBeGreaterThan(0);
    expect(at(1.45).quiet).toBeLessThan(1);
    expect(at(1.85)).toMatchObject({ quiet: 1 });
    expect(at(1.85).flash).toBeGreaterThan(0.8);
    const closing = at(2.65);
    expect(closing.gap).toBeGreaterThan(0);
    expect(closing.gap).toBeLessThan(closing.width);
    expect(closing.pinch).toBeCloseTo((closing.width - closing.gap) / 2);
    expect(at(3.3)).toMatchObject({ gap: 0 });
    expect(at(4.55).pinch).toBeLessThan(0.01);
  });

  it("is continuous: no jumps between samples 1 ms apart", () => {
    let previous = snipAt(0);
    for (let t = 0.001; t < SNIP_PERIOD * 2; t += 0.001) {
      const next = snipAt(t);
      if (Math.floor(t / SNIP_PERIOD) === Math.floor((t - 0.001) / SNIP_PERIOD)) {
        expect(Math.abs(next.gap - previous.gap)).toBeLessThan(0.01);
        expect(Math.abs(next.pinch - previous.pinch)).toBeLessThan(0.01);
        expect(Math.abs(next.quiet - previous.quiet)).toBeLessThan(0.02);
      }
      previous = next;
    }
  });

  it("starts each cycle at rest, so cycle boundaries are seamless", () => {
    const end = snipAt(SNIP_PERIOD * 2 - 1e-6);
    const start = snipAt(SNIP_PERIOD * 2);
    expect(end.pinch).toBeLessThan(1e-3);
    expect(start).toMatchObject({ quiet: 0, pinch: 0, flash: 0 });
  });

  it("keeps the window on screen and varies it per cycle", () => {
    const centres = new Set<number>();
    for (let n = 0; n < 20; n += 1) {
      const s = snipAt(n * SNIP_PERIOD + 0.1);
      expect(s.center - s.width / 2).toBeGreaterThan(0.15);
      expect(s.center + s.width / 2).toBeLessThan(0.85);
      centres.add(Math.round(s.center * 100));
    }
    expect(centres.size).toBeGreaterThan(5);
  });
});

describe("renderScale", () => {
  it("caps device pixel ratio and total pixels", () => {
    expect(renderScale(1000, 600, 1)).toBe(1);
    expect(renderScale(1000, 600, 3)).toBe(1.5);
    const scale = renderScale(3840, 2160, 2);
    expect(3840 * 2160 * scale * scale).toBeLessThanOrEqual(2_000_000 + 1);
    expect(renderScale(10, 10, 0)).toBe(1);
  });
});

describe("shader source", () => {
  it("uses the brand palette and no violet", () => {
    expect(FRAGMENT_SHADER).toContain("#60A5FA");
    expect(FRAGMENT_SHADER).toContain("#2DD4BF");
    expect(FRAGMENT_SHADER).toContain("#FFC43D");
    expect(FRAGMENT_SHADER.toLowerCase()).not.toMatch(/violet|#8b5cf6|#a78bfa/);
  });
});
