"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ProTag } from "@/components/licence-dialog";
import { RangeSlider } from "@/components/range-slider";
import { PlusIcon, RefreshIcon, UploadIcon } from "@/components/ui/animated-icons";
import { Button } from "@/components/ui/button";
import {
  LIBRARY_IMAGES,
  LIBRARY_PREVIEW_COUNT,
  libraryThumbSrc,
  type ImageFinish,
} from "@/lib/backgrounds/image-library";
import { SCENES, type SceneKind } from "@/lib/backgrounds/scenes";
import { generatedArtDataUrl, shaderSceneDataUrl } from "@/lib/backgrounds/shader-render";
import { SHADER_SCENES, type ShaderSceneKind } from "@/lib/backgrounds/shader-scenes";
import { NO_BACKGROUND } from "@/lib/backgrounds/types";
import { ditherLook } from "@/lib/backgrounds/dither-styles";
import { ditherUpload, libraryThumbUrl, sceneDataUrl } from "@/lib/backgrounds/wallpaper-canvas";
import { DEFAULT_FRAME, FRAME_LIMITS } from "@/lib/export/frame-layout";
import { customBackgroundAllowed, tiltAllowed } from "@/lib/licence/plan";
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
  const background = useFrameStore((state) => state.background);
  const style = useFrameStore((state) => state.style);
  const upload = useFrameStore((state) => state.upload);
  const setBackground = useFrameStore((state) => state.setBackground);
  const pickScene = useFrameStore((state) => state.pickScene);
  const pickShader = useFrameStore((state) => state.pickShader);
  const generate = useFrameStore((state) => state.generate);
  const generated = useFrameStore((state) => state.generated);
  const generatedThumbs = useGeneratedThumbs(generated);
  const shuffle = useFrameStore((state) => state.shuffle);
  const setUpload = useFrameStore((state) => state.setUpload);
  const setStyle = useFrameStore((state) => state.setStyle);
  const setError = useStudioStore((state) => state.setError);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const plan = useLicenceStore((state) => state.plan);
  const openLicence = useLicenceStore((state) => state.openDialog);
  const source = useStudioStore((state) => state.review?.manifest.source ?? state.source);
  const uploadsAllowed = customBackgroundAllowed(plan);
  const tiltOk = tiltAllowed(plan, source);

  const selectedShader = background.kind === "shader" ? background.shader : null;
  const shaderThumbs = useShaderThumbs(selectedShader, background.kind === "shader" ? background.seed : null);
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
        {background.kind === "scene" ||
        background.kind === "shader" ||
        background.kind === "generated" ||
        background.kind === "image" ? (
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
            onSelect={() => pickScene(scene.kind)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
            <img src={thumbs[scene.kind]} alt="" className="h-full w-full object-cover [image-rendering:pixelated]" />
          </Swatch>
        ))}
        <Swatch
          label={reading ? "Reading…" : upload ? "Your image" : "Upload"}
          checked={background.kind === "upload"}
          onSelect={() =>
            !uploadsAllowed
              ? openLicence(true, "Your own background images are part of Pro.")
              : upload
                ? setBackground(upload)
                : fileRef.current?.click()
          }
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
      <ImageLibrary />
      <span id="generate-label" className="text-[13px] text-muted-foreground">
        Generated
      </span>
      <div role="group" aria-labelledby="generate-label" className="-mt-1.5 grid grid-cols-4 gap-1.5">
        <Swatch label="New image" checked={false} onSelect={generate}>
          <span className="grid h-full w-full place-items-center border border-dashed border-primary/50 bg-primary/10 text-primary">
            <PlusIcon size={16} aria-hidden />
          </span>
        </Swatch>
        {generated.map((seed) => (
          <Swatch
            key={seed}
            label={`Image ${seed % 10000}`}
            checked={background.kind === "generated" && background.seed === seed}
            onSelect={() => setBackground({ kind: "generated", seed })}
          >
            {generatedThumbs[seed] ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img
                src={generatedThumbs[seed]}
                alt=""
                className="h-full w-full object-cover [image-rendering:pixelated]"
              />
            ) : (
              <span className="block h-full w-full animate-pulse bg-raised motion-reduce:animate-none" />
            )}
          </Swatch>
        ))}
      </div>

      <span id="shader-label" className="text-[13px] text-muted-foreground">
        Shaders
      </span>
      <div role="group" aria-labelledby="shader-label" className="-mt-1.5 grid grid-cols-4 gap-1.5">
        {SHADER_SCENES.map((scene) => (
          <Swatch
            key={scene.kind}
            label={scene.label}
            checked={selectedShader === scene.kind}
            onSelect={() => pickShader(scene.kind)}
          >
            {shaderThumbs[scene.kind] ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img src={shaderThumbs[scene.kind]} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="block h-full w-full bg-surface" />
            )}
          </Swatch>
        ))}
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
        Your recording sits on the wallpaper in the exported video. Uploads (Pro) are dithered to match and stay in this
        browser. Images from the dither-assets library. Shaders by Paper (paper.design).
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
          <FrameToggle label="Shadow" on={style.shadow} onToggle={() => setStyle({ shadow: !style.shadow })} />
          <FrameToggle label="Window frame" on={style.chrome} onToggle={() => setStyle({ chrome: !style.chrome })} />
          <FrameToggle
            label="3D tilt on zooms"
            on={style.tilt && tiltOk}
            pro={!tiltOk}
            onToggle={() => (tiltOk ? setStyle({ tilt: !style.tilt }) : openLicence(true, "3D tilt is part of Pro."))}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Bundled image backdrops, dithered or as photos; free on every plan. */
function ImageLibrary() {
  const background = useFrameStore((state) => state.background);
  const setBackground = useFrameStore((state) => state.setBackground);
  const [finishPref, setFinishPref] = useState<ImageFinish>("dither");
  const selected = background.kind === "image" ? background.image : null;
  const finish: ImageFinish = background.kind === "image" ? background.finish : finishPref;
  const selectedIndex = LIBRARY_IMAGES.findIndex((image) => image.id === selected);
  const [expanded, setExpanded] = useState(false);
  const showAll = expanded || selectedIndex >= LIBRARY_PREVIEW_COUNT;
  const visible = showAll ? LIBRARY_IMAGES : LIBRARY_IMAGES.slice(0, LIBRARY_PREVIEW_COUNT);
  const seed = background.kind === "image" ? background.seed : undefined;
  const ditheredThumbs = useDitheredThumbs(finish === "dither" ? visible.map((image) => image.id) : [], selected, seed);
  const look = selected && finish === "dither" ? ditherLook(selected, seed).style.label : null;

  const pickFinish = (next: ImageFinish) => {
    setFinishPref(next);
    if (background.kind === "image") setBackground({ ...background, finish: next });
  };

  return (
    <>
      <div className="flex h-7 items-center justify-between">
        <span id="image-label" className="text-[13px] text-muted-foreground">
          Images
          {look ? <span className="ml-1.5 text-[11px] text-ink">{look}</span> : null}
        </span>
        <div className="flex rounded-full bg-white/[0.055] p-0.5" role="radiogroup" aria-label="Image finish">
          {(["dither", "photo"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={finish === value}
              onClick={() => pickFinish(value)}
              className={`h-6 rounded-full px-2.5 text-[11px] font-semibold transition-colors duration-150 ${
                finish === value ? "bg-raised text-ink" : "studio-link"
              }`}
            >
              {value === "dither" ? "Dither" : "Photo"}
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-labelledby="image-label" className="-mt-1.5 grid grid-cols-4 gap-1.5">
        {visible.map((image) => (
          <Swatch
            key={image.id}
            label={image.label}
            checked={selected === image.id}
            onSelect={() => setBackground({ kind: "image", image: image.id, finish })}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small static or dithered thumbnail */}
            <img
              src={
                finish === "dither"
                  ? (ditheredThumbs[image.id] ?? libraryThumbSrc(image.id))
                  : libraryThumbSrc(image.id)
              }
              alt=""
              loading="lazy"
              decoding="async"
              className={`h-full w-full object-cover ${finish === "dither" && ditheredThumbs[image.id] ? "[image-rendering:pixelated]" : ""}`}
            />
          </Swatch>
        ))}
      </div>
      {LIBRARY_IMAGES.length > LIBRARY_PREVIEW_COUNT ? (
        <Button
          size="sm"
          variant="ghost"
          className="-mt-1 self-start text-muted-foreground"
          onClick={() => setExpanded((value) => !value)}
          disabled={selectedIndex >= LIBRARY_PREVIEW_COUNT}
        >
          {showAll ? "Show fewer" : `Show all ${LIBRARY_IMAGES.length}`}
        </Button>
      ) : null}
    </>
  );
}

/**
 * Dithered swatches, each in its image's own look (the selected one follows
 * its shuffle seed). Made one by one after mount and cached by the painter.
 */
function useDitheredThumbs(ids: readonly string[], selected: string | null, seed: number | undefined) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const key = ids.join(",");
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const id of key ? key.split(",") : []) {
        try {
          const url = await libraryThumbUrl(id, id === selected ? seed : undefined);
          if (cancelled) return;
          setThumbs((current) => (current[id] === url ? current : { ...current, [id]: url }));
        } catch {
          // Keep the photo thumbnail.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, selected, seed]);
  return thumbs;
}

/** On/off row for a framing option, with a Pro tag when it's locked. */
function FrameToggle({
  label,
  on,
  pro = false,
  onToggle,
}: {
  label: string;
  on: boolean;
  pro?: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      size="lg"
      variant={on ? "outline" : "ghost"}
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className={`justify-between px-3 text-sm font-medium ${on ? "text-ink" : "text-muted-foreground"}`}
    >
      <span className="flex items-center gap-2">
        {label}
        {pro ? <ProTag /> : null}
      </span>
      <span
        className={`h-2 w-2 rounded-full transition-colors duration-150 ${
          on ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"
        }`}
        aria-hidden
      />
    </Button>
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

const shaderThumbCache = new Map<string, string>();

/**
 * Shader swatches render through WebGL, so they're made one at a time after
 * mount and cached; the selected one follows its seed.
 */
function useShaderThumbs(
  selected: ShaderSceneKind | null,
  seed: number | null,
): Partial<Record<ShaderSceneKind, string>> {
  const [thumbs, setThumbs] = useState<Partial<Record<ShaderSceneKind, string>>>({});
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const scene of SHADER_SCENES) {
        const thumbSeed = scene.kind === selected && seed !== null ? seed : SWATCH_SEED;
        const key = `${scene.kind}:${thumbSeed}`;
        let url = shaderThumbCache.get(key);
        if (!url) {
          try {
            url = await shaderSceneDataUrl(scene.kind, thumbSeed, 96, 54);
            shaderThumbCache.set(key, url);
          } catch {
            continue;
          }
        }
        if (cancelled) return;
        const ready = url;
        setThumbs((current) => (current[scene.kind] === ready ? current : { ...current, [scene.kind]: ready }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected, seed]);
  return thumbs;
}

const generatedThumbCache = new Map<number, string>();

/** Thumbnails for recently generated images, rendered one at a time and cached. */
function useGeneratedThumbs(seeds: readonly number[]): Record<number, string> {
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const seed of seeds) {
        let url = generatedThumbCache.get(seed);
        if (!url) {
          try {
            url = await generatedArtDataUrl(seed, 128, 72);
            generatedThumbCache.set(seed, url);
          } catch {
            continue;
          }
        }
        if (cancelled) return;
        const ready = url;
        setThumbs((current) => (current[seed] === ready ? current : { ...current, [seed]: ready }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [seeds]);
  return thumbs;
}
