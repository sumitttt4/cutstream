"use client";

import { useEffect, useRef, useState } from "react";
import { FRAGMENT_SHADER, VERTEX_SHADER, renderScale, snipAt } from "@/lib/landing/waveform-shader";

type Variant = "hero" | "calm";

const SETTINGS: Record<Variant, { baseline: number; energy: number; snips: boolean; speed: number }> = {
  hero: { baseline: 0.2, energy: 1, snips: true, speed: 1 },
  calm: { baseline: 0.12, energy: 0.6, snips: false, speed: 0.55 },
};

/** Still frame for reduced motion: mid-snip, so the idea still reads. */
const STILL_TIME = 1.95;

/**
 * WebGL2 "living waveform". Renders only while on screen and the tab is
 * visible; reduced motion gets one still frame; no WebGL2 → CSS fallback.
 * Decorative: hidden from assistive tech and pointer events.
 */
export function WaveformShader({ variant, className = "" }: { variant: Variant; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    const program = gl ? createProgram(gl) : null;
    if (!gl || !program) {
      const id = requestAnimationFrame(() => setFallback(true));
      return () => cancelAnimationFrame(id);
    }

    const settings = SETTINGS[variant];
    const vao = gl.createVertexArray();
    const uniforms = {
      res: gl.getUniformLocation(program, "u_res"),
      time: gl.getUniformLocation(program, "u_time"),
      snip: gl.getUniformLocation(program, "u_snip"),
      pinch: gl.getUniformLocation(program, "u_pinch"),
      baseline: gl.getUniformLocation(program, "u_baseline"),
      energy: gl.getUniformLocation(program, "u_energy"),
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let onScreen = false;
    let lost = false;
    let elapsed = 0; // seconds of animation actually shown (pauses don't skip ahead)
    let last = 0;
    let frames = 0;

    const draw = (time: number) => {
      if (lost) return;
      const snip = settings.snips ? snipAt(time) : { center: 0.5, gap: 0, quiet: 0, flash: 0, pinch: 0 };
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.res, canvas.width, canvas.height);
      gl.uniform1f(uniforms.time, time * settings.speed);
      gl.uniform4f(uniforms.snip, snip.center, snip.gap, snip.quiet, snip.flash);
      gl.uniform1f(uniforms.pinch, snip.pinch);
      gl.uniform1f(uniforms.baseline, settings.baseline);
      gl.uniform1f(uniforms.energy, settings.energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames += 1;
      canvas.dataset.frames = String(frames);
    };

    const running = () => onScreen && !reduced.matches && document.visibilityState === "visible" && !lost;

    const loop = (now: number) => {
      raf = 0;
      if (!running()) return;
      if (last) elapsed += Math.min(0.1, (now - last) / 1000);
      last = now;
      draw(elapsed);
      raf = requestAnimationFrame(loop);
    };

    const update = () => {
      if (running()) {
        if (!raf) {
          last = 0;
          raf = requestAnimationFrame(loop);
        }
      } else {
        cancelAnimationFrame(raf);
        raf = 0;
        if (reduced.matches && onScreen) draw(STILL_TIME);
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      // Soft glow needs little resolution: cap at 1.25 DPR and ~1.4 MP.
      const scale = renderScale(rect.width, rect.height, window.devicePixelRatio, 1.25, 1_400_000);
      const width = Math.max(1, Math.round(rect.width * scale));
      const height = Math.max(1, Math.round(rect.height * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        if (!running()) draw(reduced.matches ? STILL_TIME : elapsed);
      }
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? false;
      update();
    });
    intersection.observe(canvas);
    const onLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      update();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    resize();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, [variant]);

  return (
    <div className={`pointer-events-none ${className}`} aria-hidden>
      {fallback ? (
        <div
          className="h-full w-full"
          style={{
            background:
              "radial-gradient(60% 40% at 30% 72%, rgba(96,165,250,0.28), transparent 70%), radial-gradient(50% 35% at 70% 70%, rgba(45,212,191,0.22), transparent 70%), #000",
          }}
        />
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
    </div>
  );
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("Waveform shader failed to compile:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Waveform shader failed to link:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}
