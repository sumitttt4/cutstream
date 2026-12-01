import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon: waveform bars split by the amber cut line. */
export default function AppleIcon() {
  const bar = (height: number, color: string) => (
    <div style={{ width: 16, height, borderRadius: 8, background: color }} />
  );
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        background: "#0b0b0c",
      }}
    >
      {bar(46, "#4f6bff")}
      {bar(82, "#4f6bff")}
      <div style={{ width: 6, height: 120, borderRadius: 3, background: "#ffc43d" }} />
      {bar(82, "#2dd4bf")}
      {bar(46, "#2dd4bf")}
    </div>,
    size,
  );
}
