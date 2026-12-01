"use client";

import { useRef } from "react";
import { Wand2 } from "lucide-react";
import { suggestThresholdDb } from "@/lib/detectors/adaptive-threshold";
import { DEFAULT_RULES, type DetectorRules } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

const KEY_BURST_MS = 800;
// Only keys that move a slider checkpoint; Ctrl/⌘ Z must reach undo untouched.
const VALUE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);

type NumericRule = Exclude<keyof DetectorRules, "silenceEnabled" | "idleEnabled">;

const SLIDERS: Array<{ key: NumericRule; label: string; min: number; max: number; step: number; unit: string; digits: number }> = [
  { key: "thresholdDb", label: "Threshold", min: -70, max: -10, step: 1, unit: "dBFS", digits: 0 },
  { key: "hysteresisDb", label: "Hysteresis", min: 0, max: 12, step: 0.5, unit: "dB", digits: 1 },
  { key: "minSilenceSec", label: "Min silence", min: 0.1, max: 3, step: 0.05, unit: "s", digits: 2 },
  { key: "minSoundSec", label: "Min sound", min: 0, max: 0.5, step: 0.01, unit: "s", digits: 2 },
  { key: "paddingSec", label: "Padding", min: 0, max: 0.5, step: 0.01, unit: "s", digits: 2 },
  { key: "idleDiffPct", label: "Idle motion", min: 0, max: 0.2, step: 0.002, unit: "%", digits: 3 },
];

export function RulesSidebar() {
  const review = useStudioStore((state) => state.review);
  const rules = useStudioStore((state) => state.rules);
  const setRules = useStudioStore((state) => state.setRules);
  const checkpoint = useStudioStore((state) => state.checkpoint);
  const setNotice = useStudioStore((state) => state.setNotice);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const lastKeyAt = useRef(0);

  /** A burst of arrow presses is one gesture, so it is one undo step. */
  const keyCheckpoint = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || !VALUE_KEYS.has(event.key)) return;
    const now = performance.now();
    if (now - lastKeyAt.current > KEY_BURST_MS) checkpoint();
    lastKeyAt.current = now;
  };

  const autoThreshold = () => {
    const suggestion = review ? suggestThresholdDb(review.audioEnvelope) : null;
    if (suggestion === null) {
      setNotice("Not enough contrast between speech and quiet to suggest a threshold.");
      return;
    }
    checkpoint();
    setRules({ thresholdDb: suggestion });
    setNotice(`Threshold set to ${suggestion} dBFS from this take.`);
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Detection rules">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Rules</h2>
        <button
          type="button"
          className="studio-link h-8 text-xs disabled:opacity-40"
          disabled={busy}
          onClick={() => {
            checkpoint();
            setRules(DEFAULT_RULES);
          }}
        >
          Reset
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Toggle
          label="Silence"
          checked={rules.silenceEnabled}
          disabled={busy || review?.manifest.hasAudio === false}
          onChange={(value) => {
            checkpoint();
            setRules({ silenceEnabled: value });
          }}
        />
        <Toggle
          label="Idle screen"
          checked={rules.idleEnabled}
          disabled={busy || review?.manifest.hasVideo === false}
          onChange={(value) => {
            checkpoint();
            setRules({ idleEnabled: value });
          }}
        />
      </div>

      <div className="flex flex-col gap-3">
        {SLIDERS.map((slider) => (
          <label key={slider.key} className="flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted">{slider.label}</span>
              <span className="font-mono tabular-nums text-ink">
                {rules[slider.key].toFixed(slider.digits)} {slider.unit}
              </span>
            </span>
            <input
              type="range"
              className="studio-range"
              min={slider.min}
              max={slider.max}
              step={slider.step}
              value={rules[slider.key]}
              disabled={busy}
              onPointerDown={() => {
                lastKeyAt.current = 0;
                checkpoint();
              }}
              onKeyDown={keyCheckpoint}
              onChange={(event) => setRules({ [slider.key]: Number(event.target.value) })}
            />
          </label>
        ))}
      </div>

      <button
        type="button"
        className="studio-button studio-button-secondary w-full"
        onClick={autoThreshold}
        disabled={busy || review?.manifest.hasAudio === false}
      >
        <Wand2 size={15} aria-hidden />
        Auto threshold from this take
      </button>
    </section>
  );
}

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`studio-button studio-button-secondary justify-between px-3 text-sm ${
        checked ? "text-ink" : "bg-transparent text-muted shadow-none"
      }`}
    >
      {label}
      <span className={`h-2 w-2 rounded-full transition-colors duration-150 ${checked ? "bg-accent shadow-[0_0_8px_var(--accent)]" : "bg-white/20"}`} aria-hidden />
    </button>
  );
}
