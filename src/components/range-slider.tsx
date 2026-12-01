"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

/**
 * Native range input (keyboard + screen-reader support for free) with a custom
 * track: blue fill up to the thumb's centre and a tick at the default value.
 */
export function RangeSlider({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  format,
  disabled,
  action,
  onGestureStart,
  onKeyDown,
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  format: (value: number) => string;
  disabled?: boolean;
  /** Optional control rendered beside the value, e.g. an "Auto" button. */
  action?: ReactNode;
  onGestureStart: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onChange: (value: number) => void;
  onReset: () => void;
}) {
  const span = max - min || 1;
  const progress = clamp01((value - min) / span);
  const tick = clamp01((defaultValue - min) / span);
  const modified = Math.abs(value - defaultValue) > step / 2;
  const id = `range-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <div
      className="flex flex-col gap-2"
      onDoubleClick={() => {
        if (!disabled && modified) onReset();
      }}
      title={modified ? "Double-click to reset to the default" : undefined}
    >
      <div className="flex h-5 items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] text-muted">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {action}
          <output
            htmlFor={id}
            className={`font-mono text-xs tabular-nums transition-colors duration-150 ${
              modified ? "text-accent" : "text-ink"
            }`}
          >
            {format(value)}
          </output>
        </div>
      </div>
      <input
        id={id}
        type="range"
        className="studio-range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ "--p": progress, "--tick": tick } as CSSProperties}
        onPointerDown={onGestureStart}
        onKeyDown={onKeyDown}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
