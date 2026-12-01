import { describe, expect, it } from "vitest";
import { EnvelopeBuffer } from "@/lib/detectors/envelope-buffer";

describe("EnvelopeBuffer", () => {
  it("fills skipped hops forward and grows past its capacity", () => {
    const buffer = new EnvelopeBuffer(-120, 2);
    buffer.set(1, -30);
    buffer.set(4, -10);
    expect(Array.from(buffer.view())).toEqual([-120, -30, -30, -30, -10]);
    buffer.setRange(5, 8, 2);
    expect(buffer.length).toBe(8);
    expect(buffer.last()).toBe(2);
  });

  it("ignores invalid indices", () => {
    const buffer = new EnvelopeBuffer(0);
    buffer.set(-1, 5);
    buffer.set(1.5, 5);
    expect(buffer.length).toBe(0);
    expect(buffer.last()).toBeNull();
  });
});
