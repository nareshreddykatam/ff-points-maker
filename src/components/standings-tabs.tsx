"use client";
import { useState, type ReactNode } from "react";
export function StandingsTabs({
  match,
  overall,
  players,
}: {
  match: ReactNode;
  overall: ReactNode;
  players: ReactNode;
}) {
  const [current, setCurrent] = useState(0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" aria-label="Standings views">
        {["Match results", "Overall standings", "Player leaderboard"].map(
          (label, index) => (
            <button
              key={label}
              type="button"
              className={current === index ? "action" : "secondary"}
              aria-pressed={current === index}
              onClick={() => setCurrent(index)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {[match, overall, players][current]}
    </div>
  );
}
