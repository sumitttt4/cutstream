import { describe, expect, it } from "vitest";
import { isShortcutLabel, shortcutAt, SHORTCUT_HOLD_SEC } from "@/lib/zoom/keystrokes";
import { POINTER_KIND, buildPointerTrack, decodeShortcuts } from "@/lib/zoom/pointer-track";

describe("isShortcutLabel", () => {
  it("accepts modifier combos with Ctrl or ⌘", () => {
    for (const label of ["⌘S", "⌘⇧P", "⌃⌥↵", "Ctrl+S", "Ctrl+Shift+P", "Ctrl+Alt+F5", "Win+Tab", "⌘/"]) {
      expect(isShortcutLabel(label), label).toBe(true);
    }
  });

  it("rejects plain keys, text and lookalikes", () => {
    for (const label of ["S", "⇧S", "⌥E", "Alt+X", "Shift+A", "hello", "⌘SS", "Ctrl+hello", "⌘é", "", 42, null]) {
      expect(isShortcutLabel(label), String(label)).toBe(false);
    }
  });
});

describe("shortcutAt", () => {
  const presses = [
    { t: 1, label: "⌘S" },
    { t: 1.5, label: "⌘K" },
  ];

  it("shows the latest press, fades and expires", () => {
    expect(shortcutAt(presses, 0.5)).toBeNull();
    expect(shortcutAt(presses, 1)?.opacity).toBe(0);
    expect(shortcutAt(presses, 1.2)).toEqual({ label: "⌘S", opacity: 1 });
    expect(shortcutAt(presses, 1.6)?.label).toBe("⌘K");
    expect(shortcutAt(presses, 1.5 + SHORTCUT_HOLD_SEC + 0.01)).toBeNull();
  });
});

describe("pointer track shortcuts", () => {
  it("keeps valid shortcuts apart from pointer samples and drops anything else", () => {
    const track = buildPointerTrack(
      [
        { at: 1000, x: 0.5, y: 0.5, kind: POINTER_KIND.move },
        { at: 2000, x: 0.5, y: 0.5, kind: POINTER_KIND.shortcut, label: "⌘S" },
        { at: 2500, x: 0.5, y: 0.5, kind: POINTER_KIND.shortcut, label: "my password" },
      ],
      0,
      10,
      { width: 1280, height: 720 },
    );
    expect(track?.samples).toHaveLength(4);
    expect(decodeShortcuts(track)).toEqual([{ t: 2, label: "⌘S" }]);
  });
});
