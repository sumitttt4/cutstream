export function Kbd({ children, tone = "default" }: { children: string; tone?: "default" | "onAccent" }) {
  return (
    <kbd
      className={`hidden rounded-[4px] border px-1 font-mono text-[11px] leading-4 sm:inline ${
        tone === "onAccent" ? "border-white/30 text-white/80" : "border-hairline text-muted"
      }`}
    >
      {children}
    </kbd>
  );
}
