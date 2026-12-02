"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ProTag } from "@/components/licence-dialog";
import { RangeSlider } from "@/components/range-slider";
import { RefreshIcon, UploadIcon } from "@/components/ui/animated-icons";
import { Button } from "@/components/ui/button";
import { SCENES, type SceneKind } from "@/lib/backgrounds/scenes";
import { NO_BACKGROUND } from "@/lib/backgrounds/types";
import { ditherUpload, sceneDataUrl } from "@/lib/backgrounds/wallpaper-canvas";
import { DEFAULT_FRAME, FRAME_LIMITS } from "@/lib/export/frame-layout";
import { useFrameStore } from "@/store/use-frame-store";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";

/** Seed for swatches of scenes that are not selected, so the grid is stable. */
const SWATCH_SEED = 4;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/**
 * Export background: none, a generated dithered nature scene, or your own
 * image (dithered the same way). Padding, corners and shadow frame the
 * recording on it. The review player previews the result.
 */
export function BackgroundPicker() {
  const storedBackground = useFrameStore((state) => state.background);
  const pro = useLicenceStore((state) => state.plan === "pro");
  const openLicence = useLicenceStore((state) => state.openDialog);
  // Backgrounds are Pro: on the free plan the export is always the plain recording.
  const background = pro ? storedBackground : NO_BACKGROUND;
  const requirePro = (action: () => void) =>
    pro ? action() : openLicence(true, "Export backgrounds are part of Pro.");
  const style = useFrameStore((state) => state.style);
  const upload = useFrameStore((state) => state.upload);
  const setBackground = useFrameStore((state) => state.setBackground);
  const pickScene = useFrameStore((state) => state.pickScene);
  const shuffle = useFrameStore((state) => state.shuffle);
  const setUpload = useFrameStore((state) => state.setUpload);
  const setStyle = useFrameStore((state) => state.setStyle);
  const setError = useStudioStore((state) => state.setError);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const selectedSeed = background.kind === "scene" ? background.seed : null;
  const selectedScene = background.kind === "scene" ? background.scene : null;
  const thumbs = useMemo(
    () =>
      Object.fromEntries(
        SCENES.map((scene) => [
          scene.kind,
          sceneDataUrl(
            {
              kind: "scene",
              scene: scene.kind,
              seed: scene.kind === selectedScene ? (selectedSeed ?? SWATCH_SEED) : SWATCH_SEED,
            },
            96,
            54,
          ),
        ]),
      ) as Record<SceneKind, string>,
    [selectedScene, selectedSeed],
  );

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Choose an image file (PNG, JPEG, WebP).");
    if (file.size > MAX_UPLOAD_BYTES) return setError("That image is over 25 MB. Choose a smaller one.");
    setReading(true);
    try {
      setUpload(await ditherUpload(file), file.name);
    } catch {
      setError("Could not read that image. Try a PNG or JPEG.");
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const framed = background.kind !== "none";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-7 items-center justify-between">
        <span id="bg-label" className="text-[13px] text-muted-foreground">
          Background
        </span>
        {!pro ? <ProTag /> : null}
        {background.kind === "scene" ? (
          <Button size="sm" variant="ghost" className="-mr-1.5 h-7 text-muted-foreground" onClick={shuffle}>
            <RefreshIcon size={14} aria-hidden />
            Shuffle
          </Button>
        ) : background.kind === "upload" ? (
          <Button
            size="sm"
            variant="ghost"
            className="-mr-1.5 h-7 text-muted-foreground"
            onClick={() => fileRef.current?.click()}
          >
            <UploadIcon size={14} aria-hidden />
            Replace
          </Button>
        ) : null}
      </div>

      <div role="group" aria-labelledby="bg-label" className="grid grid-cols-4 gap-1.5">
        <Swatch label="None" checked={!framed} onSelect={() => setBackground(NO_BACKGROUND)}>
          <span className="grid h-full w-full place-items-center bg-surface">
            <span className="h-[55%] w-[70%] rounded-[3px] border border-control-line bg-raised" />
          </span>
        </Swatch>
        {SCENES.map((scene) => (
          <Swatch
            key={scene.kind}
            label={scene.label}
            checked={selectedScene === scene.kind}
            onSelect={() => requirePro(() => pickScene(scene.kind))}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
            <img src={thumbs[scene.kind]} alt="" className="h-full w-full object-cover [image-rendering:pixelated]" />
          </Swatch>
        ))}
        <Swatch
          label={reading ? "Reading…" : upload ? "Your image" : "Upload"}
          checked={background.kind === "upload"}
          onSelect={() => requirePro(() => (upload ? setBackground(upload) : fileRef.current?.click()))}
        >
          {upload ? (
            // eslint-disable-next-line @next/next/no-img-element -- local dithered upload
            <img src={upload.dataUrl} alt="" className="h-full w-full object-cover [image-rendering:pixelated]" />
          ) : (
            <span className="grid h-full w-full place-items-center border border-dashed border-control-line bg-surface text-muted-foreground">
              <UploadIcon size={16} aria-hidden />
            </span>
          )}
        </Swatch>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <p className="text-xs leading-5 text-muted-foreground">
        Your recording sits on the wallpaper in the exported video. Uploads are dithered to match and stay in this
        browser.
      </p>

      {framed ? (
        <div className="studio-enter flex flex-col gap-3">
          <RangeSlider
            label="Frame padding"
            value={style.padding}
            min={FRAME_LIMITS.padding[0]}
            max={FRAME_LIMITS.padding[1]}
            step={0.005}
            defaultValue={DEFAULT_FRAME.padding}
            format={(value) => `${Math.round(value * 100)}%`}
            onGestureStart={() => undefined}
            onKeyDown={() => undefined}
            onChange={(padding) => setStyle({ padding })}
            onReset={() => setStyle({ padding: DEFAULT_FRAME.padding })}
          />
          <RangeSlider
            label="Corner radius"
            value={style.radius}
            min={FRAME_LIMITS.radius[0]}
            max={FRAME_LIMITS.radius[1]}
            step={0.0025}
            defaultValue={DEFAULT_FRAME.radius}
            format={(value) => `${(value * 100).toFixed(1)}%`}
            onGestureStart={() => undefined}
            onKeyDown={() => undefined}
            onChange={(radius) => setStyle({ radius })}
            onReset={() => setStyle({ radius: DEFAULT_FRAME.radius })}
          />
          <Button
            size="lg"
            variant={style.shadow ? "outline" : "ghost"}
            role="switch"
            aria-checked={style.shadow}
            onClick={() => setStyle({ shadow: !style.shadow })}
            className={`justify-between px-3 text-sm font-medium ${style.shadow ? "text-ink" : "text-muted-foreground"}`}
          >
            Shadow
            <span
              className={`h-2 w-2 rounded-full transition-colors duration-150 ${
                style.shadow ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"
              }`}
              aria-hidden
            />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Swatch({
  label,
  checked,
  onSelect,
  children,
}: {
  label: string;
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={label}
      onClick={onSelect}
      data-press
      className="group flex flex-col items-stretch gap-1 rounded-[8px] text-left outline-none"
    >
      <span
        className={`block aspect-video overflow-hidden rounded-[6px] ring-offset-2 ring-offset-surface transition-shadow duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring ${
          checked ? "ring-2 ring-primary" : "ring-1 ring-control-line"
        }`}
      >
        {children}
      </span>
      <span className={`truncate text-[11px] ${checked ? "text-ink" : "text-muted-foreground"}`}>{label}</span>
    </button>
  );
}
