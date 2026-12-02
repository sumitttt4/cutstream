export function Kbd({ children, tone = "default" }: { children: string; tone?: "default" | "onAccent" }) {
  return (
    <kbd
      className={`hidden rounded-[4px] border px-1 font-num text-[11px] leading-4 sm:inline ${
        tone === "onAccent" ? "border-white/50 text-white" : "border-hairline text-muted-foreground"
      }`}
    >
      {children}
    </kbd>
  );
}
