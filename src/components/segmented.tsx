"use client";

/** A small set of mutually exclusive choices as pressed-state buttons (Tab between them, Enter or Space picks). */
export function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-10 rounded-[10px] border border-control-line bg-surface p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`flex-1 rounded-[8px] text-xs font-semibold transition-colors duration-150 ${
            value === option.id ? "bg-raised text-ink" : "text-muted-foreground hover:text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
