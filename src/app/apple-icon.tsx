import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon: the CutStream mark (two clips split by the amber cut). */
export default function AppleIcon() {
  const clip = { width: 54, height: 84, borderRadius: 20, background: "#4f6bff" } as const;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0b0c",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", gap: 18 }}>
          <div style={clip} />
          <div style={clip} />
        </div>
        <div
          style={{ position: "absolute", left: 86, top: 28, width: 8, height: 124, borderRadius: 4, background: "#ffc43d" }}
        />
      </div>
    ),
    size,
  );
}
