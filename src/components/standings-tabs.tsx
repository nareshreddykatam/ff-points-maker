"use client";
import { useState, type ReactNode } from "react";
export function StandingsTabs({
  match,
  overall,
  players,
  initial = 0,
}: {
  match: ReactNode;
  overall: ReactNode;
  players: ReactNode;
  initial?: number;
}) {
  const [current, setCurrent] = useState(initial);
  return (
    <div className="space-y-3">
      <div className="event-sections" aria-label="Standings views">
        {["Overall standings", "Match standings", "Top Fraggers"].map(
          (label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={current === index}
              onClick={() => setCurrent(index)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {[overall, match, players][current]}
    </div>
  );
}
