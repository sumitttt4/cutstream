"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import type { KeyboardEvent, ReactNode } from "react";

/**
 * Glaze slider (Base UI): keyboard, pointer and screen-reader support from the
 * primitive. Blue fill up to the thumb, a tick at the default value, and a
 * 24px-tall hit area around the 4px track.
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
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onChange: (value: number) => void;
  onReset: () => void;
}) {
  const span = max - min || 1;
  const tick = clamp01((defaultValue - min) / span);
  const modified = Math.abs(value - defaultValue) > step / 2;
  const id = `range-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <div
      className="flex select-none flex-col gap-2"
      onDoubleClick={() => {
        if (!disabled && modified) onReset();
      }}
      title={modified ? "Double-click to reset to the default" : undefined}
    >
      <div className="flex h-5 items-center justify-between gap-3">
        <span id={`${id}-label`} className="text-[13px] text-muted-foreground">
          {label}
        </span>
        <div className="flex items-center gap-2">
          {action}
          <output
            htmlFor={id}
            className={`font-num text-xs tabular-nums transition-colors duration-150 ${
              modified ? "text-primary" : "text-ink"
            }`}
          >
            {format(value)}
          </output>
        </div>
      </div>
      <SliderPrimitive.Root
        data-slot="slider"
        className="w-full"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        thumbAlignment="edge"
        // Capture phase: checkpoint before Base UI applies the new value, so undo restores the old one.
        onPointerDownCapture={onGestureStart}
        onKeyDownCapture={onKeyDown}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      >
        <SliderPrimitive.Control className="relative flex h-6 w-full cursor-pointer touch-pan-y select-none items-center data-disabled:cursor-not-allowed data-disabled:opacity-40">
          <SliderPrimitive.Track data-slot="slider-track" className="relative h-1 w-full rounded-full bg-white/10">
            <SliderPrimitive.Indicator data-slot="slider-range" className="h-full rounded-full bg-primary" />
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 h-full w-0.5 -translate-x-1/2 bg-white/55"
              style={{ left: `calc(8px + (100% - 16px) * ${tick})` }}
            />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            id={id}
            aria-labelledby={`${id}-label`}
            className="block size-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.55),0_0_0_1px_rgba(0,0,0,0.25)] transition-[transform,box-shadow] duration-150 ease-[var(--ease-out)] has-[:focus-visible]:shadow-[0_1px_3px_rgba(0,0,0,0.55),0_0_0_4px_color-mix(in_oklab,var(--primary)_45%,transparent)] data-dragging:scale-115"
          />
        </SliderPrimitive.Control>
      </SliderPrimitive.Root>
    </div>
  );
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
