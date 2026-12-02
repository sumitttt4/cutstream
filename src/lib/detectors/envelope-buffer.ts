/** Append-only Float32 envelope on a fixed hop grid. Gaps are filled forward. */
export class EnvelopeBuffer {
  private data: Float32Array;
  private size = 0;

  constructor(
    private readonly fill: number,
    initialCapacity = 1200,
  ) {
    this.data = new Float32Array(initialCapacity);
  }

  get length(): number {
    return this.size;
  }

  /** Writes `value` at hop `index`, filling any skipped hops with the previous value. */
  set(index: number, value: number): void {
    if (!Number.isInteger(index) || index < 0) return;
    this.ensure(index + 1);
    const carry = this.size > 0 ? (this.data[this.size - 1] ?? this.fill) : this.fill;
    for (let hop = this.size; hop < index; hop += 1) this.data[hop] = carry;
    this.data[index] = value;
    if (index >= this.size) this.size = index + 1;
  }

  /** Writes `value` over hops [from, to), extending the envelope as needed. */
  setRange(from: number, to: number, value: number): void {
    for (let hop = Math.max(0, from); hop < to; hop += 1) this.set(hop, value);
  }

  last(): number | null {
    return this.size > 0 ? (this.data[this.size - 1] ?? null) : null;
  }

  /** A zero-copy view of the filled hops. Valid until the next write. */
  view(): Float32Array {
    return this.data.subarray(0, this.size);
  }

  private ensure(capacity: number): void {
    if (capacity <= this.data.length) return;
    const next = new Float32Array(Math.max(capacity, this.data.length * 2));
    next.set(this.data.subarray(0, this.size));
    this.data = next;
  }
}
