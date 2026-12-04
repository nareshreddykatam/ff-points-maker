"use client";

import { useState } from "react";
import {
  standardKillMultiplier,
  standardPlacementPoints,
} from "@/lib/events/scoring";

export function EventScoringSettings({ active }: { active: boolean }) {
  const [custom, setCustom] = useState(false);
  const [points, setPoints] = useState(() =>
    standardPlacementPoints.map(String),
  );
  const [multiplier, setMultiplier] = useState(String(standardKillMultiplier));

  function reset() {
    setPoints(standardPlacementPoints.map(String));
    setMultiplier(String(standardKillMultiplier));
    setCustom(false);
  }

  if (!active) return null;
  return (
    <section className="grid gap-3 rounded-lg border border-slate-800 p-3">
      <input
        type="hidden"
        name="scoring_mode"
        value={custom ? "custom" : "standard"}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">
            {custom ? "Custom scoring" : "Standard Free Fire Scoring"}
          </p>
          {!custom && (
            <p className="text-sm text-slate-300">
              12 points for Booyah · 1 point per kill
            </p>
          )}
        </div>
        <button
          type="button"
          className="secondary"
          onClick={custom ? reset : () => setCustom(true)}
        >
          {custom ? "Reset to Default" : "Customize Scoring"}
        </button>
      </div>
      {custom && (
        <>
          <label>
            Points per kill
            <input
              name="multiplier"
              type="number"
              min={0}
              step="any"
              required
              value={multiplier}
              onChange={(event) => setMultiplier(event.target.value)}
            />
          </label>
          <fieldset>
            <legend className="mb-2">Placement points</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {points.map((point, index) => (
                <label key={index}>
                  Place {index + 1}
                  <input
                    name={"p" + (index + 1)}
                    type="number"
                    step={1}
                    required
                    value={point}
                    onChange={(event) => {
                      const value = event.target.value;
                      setPoints((current) =>
                        current.map((item, i) => (i === index ? value : item)),
                      );
                    }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </section>
  );
}
