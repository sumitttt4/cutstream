import { ImageResponse } from "next/og";

export const alt = "CutStream: the screen recorder that cuts while you record";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Deterministic waveform: loud speech, a quiet gap that gets cut, then speech again. */
const BARS = Array.from({ length: 52 }, (_, i) => {
  const quiet = i >= 22 && i < 30;
  const wave = 0.45 + 0.35 * Math.sin(i * 0.9) * Math.cos(i * 0.37) + 0.2 * Math.sin(i * 2.3);
  return { quiet, height: quiet ? 6 : Math.round(24 + Math.abs(wave) * 150) };
});

/** Social preview shown when the site is shared (Open Graph / Twitter). */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 80px",
        background: "#000",
        color: "#ededed",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 32, fontWeight: 700 }}>
        <div style={{ width: 22, height: 22, borderRadius: 6, background: "#4f6bff" }} />
        CutStream
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05 }}>Record once.</div>
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05, color: "#60a5fa" }}>
          Ship it already cut.
        </div>
        <div style={{ marginTop: 18, fontSize: 28, color: "#a1a1a6" }}>
          Silence and frozen screens are removed while you record.
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, height: 180 }}>
        {BARS.map((bar, i) => (
          <div
            key={i}
            style={{
              width: 12,
              height: bar.height,
              borderRadius: 6,
              background: bar.quiet ? "#ffc43d" : i < 22 ? "#4f6bff" : "#2dd4bf",
              opacity: bar.quiet ? 0.9 : 1,
            }}
          />
        ))}
      </div>
    </div>,
    size,
  );
}
