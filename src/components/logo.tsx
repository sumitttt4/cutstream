/**
 * The CutStream mark: two clips of a take, split by the amber cut. Works from
 * 16 px up; decorative next to the wordmark, which carries the name.
 */
export function LogoMark({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden
      focusable="false"
    >
      <rect x="2" y="5" width="8.5" height="14" rx="3" fill="#4f6bff" />
      <rect x="13.5" y="5" width="8.5" height="14" rx="3" fill="#4f6bff" />
      <rect x="11.25" y="2" width="1.5" height="20" rx="0.75" fill="#ffc43d" />
    </svg>
  );
}
