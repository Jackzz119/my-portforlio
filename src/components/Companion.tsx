import { useEffect, useState } from "react";

const LINES = [
  "The workbench is warm. Pick a module.",
  "Every project here was playable before it was pretty.",
  "Try the Sugar Spire module — it smells like cocoa.",
  "The green light means the shop is open.",
  "I don't track your cursor. I just live here.",
];

const STORAGE_KEY = "companion-dismissed";

/** The workshop sprite. Ambient only: no cursor tracking, no sound, dismissible. */
export function Companion() {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(STORAGE_KEY) === "1");
  const [lineIndex, setLineIndex] = useState<number | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, dismissed ? "1" : "0");
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <div className="companion">
      {lineIndex !== null && (
        <div className="companion-bubble" role="status">
          <strong>Spark:</strong> {LINES[lineIndex]}
        </div>
      )}
      <div
        className="companion-body"
        role="button"
        tabIndex={0}
        aria-label="Spark, the workshop sprite. Activate to hear a thought."
        onClick={() => setLineIndex((i) => (i === null ? 0 : (i + 1) % LINES.length))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setLineIndex((i) => (i === null ? 0 : (i + 1) % LINES.length));
          }
        }}
      >
        <img className="companion-sprite" src="/assets/sprite.png" alt="" />
        <button
          className="companion-close"
          aria-label="Dismiss the workshop sprite"
          onClick={(e) => {
            e.stopPropagation();
            setDismissed(true);
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
