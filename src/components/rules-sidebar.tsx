"use client";

import { useMemo, useRef } from "react";
import { Wand2 } from "lucide-react";
import { RangeSlider } from "@/components/range-slider";
import { ProTag } from "@/components/licence-dialog";
import { suggestThresholdDb } from "@/lib/detectors/adaptive-threshold";
import { analyzeSession } from "@/lib/detectors/analyze";
import { formatElapsed } from "@/lib/format-elapsed";
import { autoCutAllowed } from "@/lib/licence/plan";
import { useLicenceStore } from "@/store/use-licence-store";
import { DEFAULT_RULES, type DetectorRules } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/tip";

const KEY_BURST_MS = 800;
// Only keys that move a slider checkpoint; Ctrl/⌘ Z must reach undo untouched.
const VALUE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);

type NumericRule = Exclude<keyof DetectorRules, "silenceEnabled" | "idleEnabled">;

interface SliderSpec {
  key: NumericRule;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  digits: number;
}

const SILENCE_SLIDERS: SliderSpec[] = [
  {
    key: "thresholdDb",
    label: "Threshold",
    min: -70,
    max: -10,
    step: 1,
    unit: "dBFS",
    digits: 0,
  },
  {
    key: "hysteresisDb",
    label: "Hysteresis",
    min: 0,
    max: 12,
    step: 0.5,
    unit: "dB",
    digits: 1,
  },
  {
    key: "minSilenceSec",
    label: "Min silence",
    min: 0.1,
    max: 3,
    step: 0.05,
    unit: "s",
    digits: 2,
  },
  {
    key: "minSoundSec",
    label: "Min sound",
    min: 0,
    max: 0.5,
    step: 0.01,
    unit: "s",
    digits: 2,
  },
  {
    key: "paddingSec",
    label: "Padding",
    min: 0,
    max: 0.5,
    step: 0.01,
    unit: "s",
    digits: 2,
  },
];

const IDLE_SLIDERS: SliderSpec[] = [
  {
    key: "idleDiffPct",
    label: "Motion below",
    min: 0,
    max: 0.2,
    step: 0.002,
    unit: "%",
    digits: 3,
  },
];

export function RulesSidebar() {
  const review = useStudioStore((state) => state.review);
  const rules = useStudioStore((state) => state.rules);
  const setRules = useStudioStore((state) => state.setRules);
  const checkpoint = useStudioStore((state) => state.checkpoint);
  const setNotice = useStudioStore((state) => state.setNotice);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const plan = useLicenceStore((state) => state.plan);
  const openLicence = useLicenceStore((state) => state.openDialog);
  const locked = review ? !autoCutAllowed(plan, review.manifest.source) : false;
  const lastKeyAt = useRef(0);
  // What auto-cut would remove from this take, to show on the free plan.
  const potentialSec = useMemo(() => {
    if (!review || !locked) return 0;
    return analyzeSession(
      {
        audioEnvelope: review.audioEnvelope,
        motionEnvelope: review.motionEnvelope,
        hopSec: review.manifest.hopSec,
        hasAudio: review.manifest.hasAudio,
        rawDurationSec: review.manifest.rawDurationSec,
      },
      { rules, manualCuts: [], disabledCutIds: [] },
    ).savedSec;
  }, [review, rules, locked]);
  const noAudio = review?.manifest.hasAudio === false;
  const noVideo = review?.manifest.hasVideo === false;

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

  const renderSlider = (spec: SliderSpec, disabled: boolean) => (
    <RangeSlider
      key={spec.key}
      label={spec.label}
      value={rules[spec.key]}
      min={spec.min}
      max={spec.max}
      step={spec.step}
      defaultValue={DEFAULT_RULES[spec.key]}
      format={(value) => `${value.toFixed(spec.digits)} ${spec.unit}`}
      disabled={busy || disabled}
      action={
        spec.key === "thresholdDb" ? (
          <Tip label="Suggest a threshold from this take's noise floor and speech level">
            <button type="button" className="studio-chip" onClick={autoThreshold} disabled={busy || noAudio}>
              <Wand2 size={11} aria-hidden />
              Auto
            </button>
          </Tip>
        ) : undefined
      }
      onGestureStart={() => {
        lastKeyAt.current = 0;
        checkpoint();
      }}
      onKeyDown={keyCheckpoint}
      onChange={(value) => setRules({ [spec.key]: value })}
      onReset={() => {
        checkpoint();
        setRules({ [spec.key]: DEFAULT_RULES[spec.key] });
      }}
    />
  );

  return (
    <section className="flex flex-col gap-5" aria-label="Detection rules">
      <div className="flex h-8 items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em]">
          Auto-cut rules
          {locked ? <ProTag /> : null}
        </h2>
        <button
          type="button"
          className="studio-link h-8 text-xs font-semibold disabled:opacity-40"
          disabled={busy || locked}
          onClick={() => {
            checkpoint();
            setRules(DEFAULT_RULES);
          }}
        >
          Reset all
        </button>
      </div>

      {locked ? (
        <div className="flex flex-col gap-3 rounded-control border border-amber/25 bg-amber/[0.06] p-3.5">
          <p className="text-sm leading-6 text-ink">
            {potentialSec >= 0.5 ? (
              <>
                Auto-cut found{" "}
                <span className="font-num font-semibold text-amber">{formatElapsed(potentialSec * 1000)}</span> of
                silence and idle screen in this take.
              </>
            ) : (
              "Auto-cut removes silence and idle screens while you record."
            )}
          </p>
          <p className="text-xs leading-5 text-muted-foreground">
            You can still cut by hand with Cut here (S), Cut last 5 s (X) and Manual cut (M).
          </p>
          <Button
            size="lg"
            variant="default"
            className="w-full"
            onClick={() => openLicence(true, "Auto-cut is part of Pro.")}
          >
            Unlock auto-cut
          </Button>
        </div>
      ) : null}

      <div className={`flex flex-col gap-5 ${locked ? "pointer-events-none opacity-45" : ""}`} inert={locked}>
        <div className="grid grid-cols-2 gap-2">
          <Toggle
            label="Silence"
            checked={rules.silenceEnabled}
            disabled={busy || noAudio}
            onChange={(value) => {
              checkpoint();
              setRules({ silenceEnabled: value });
            }}
          />
          <Toggle
            label="Idle screen"
            checked={rules.idleEnabled}
            disabled={busy || noVideo}
            onChange={(value) => {
              checkpoint();
              setRules({ idleEnabled: value });
            }}
          />
        </div>

        <fieldset className="flex flex-col gap-4" disabled={busy}>
          <legend className="studio-eyebrow mb-4">Silence gate</legend>
          {SILENCE_SLIDERS.map((spec) => renderSlider(spec, noAudio))}
        </fieldset>

        <fieldset className="flex flex-col gap-4" disabled={busy}>
          <legend className="studio-eyebrow mb-4">Idle screen</legend>
          {IDLE_SLIDERS.map((spec) => renderSlider(spec, noVideo))}
        </fieldset>
      </div>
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
    <Button
      size="lg"
      variant={checked ? "outline" : "ghost"}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`justify-between px-3 text-sm font-medium ${checked ? "text-ink" : "text-muted-foreground"}`}
    >
      {label}
      <span
        className={`h-2 w-2 rounded-full transition-colors duration-150 ${
          checked ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"
        }`}
        aria-hidden
      />
    </Button>
  );
}
