"use client";
import { useEffect, useState, type FormEvent } from "react";

import { SetupRosters } from "./setup-rosters";
import { parseSlotList, validateSlots } from "@/lib/events/slot-list";

const steps = [
  "Basic details",
  "Scoring rules",
  "Add teams",
  "Register players",
  "Review and create",
];
export function ScrimWizard({
  action,
  draftKey,
}: {
  action: (form: FormData) => Promise<void>;
  draftKey: string;
}) {
  const [custom, setCustom] = useState(false);
  const [showTeams, setShowTeams] = useState(false);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [matches, setMatches] = useState(1);
  const [count, setCount] = useState(2);
  const [teams, setTeams] = useState<string[]>(Array(12).fill(""));
  const [multiplier, setMultiplier] = useState("1");
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState("");
  const [placement, setPlacement] = useState<string[]>(Array(12).fill("0"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = window.setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
        if (saved) {
          setStep(Math.min(saved.step, 3));
          setName(saved.name);
          setDate(saved.date);
          setMatches(saved.matches);
          setCount(saved.count);
          setTeams(saved.teams);
          setMultiplier(saved.multiplier);
          setPasted(saved.pasted);
          setCustom(saved.custom);
          setPlacement(saved.placement);
        }
      } catch {
        /* The wizard works without browser storage. */
      }
      setReady(true);
    });
    return () => window.clearTimeout(restore);
  }, [draftKey]);
  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
          name,
          date,
          matches,
          count,
          teams,
          multiplier,
          pasted,
          custom,
          placement,
        }),
      );
    } catch {
      /* Ignore browser storage limitations. */
    }
  }, [
    ready,
    draftKey,
    step,
    name,
    date,
    matches,
    count,
    teams,
    multiplier,
    pasted,
    custom,
    placement,
  ]);

  function next(event: FormEvent<HTMLFormElement>) {
    if (step === 4) {
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        /* Storage is optional. */
      }
      return;
    }
    event.preventDefault();
    const names = teams.slice(0, count).map((t) => t.trim().toLowerCase());
    if (
      step === 2 &&
      (names.includes("") || new Set(names).size !== names.length)
    ) {
      setMessage("Enter a different name for every team.");
      return;
    }
    setMessage("");
    setStep(step + 1);
  }
  return (
    <form
      action={action}
      onSubmit={next}
      className="panel space-y-5"
      id="create-scrim"
    >
      <header>
        <p className="text-xs text-indigo-300">Step {step + 1} of 5</p>
        <h1 className="page-title">Create scrim</h1>
        <h2 className="mt-2 text-lg font-semibold">{steps[step]}</h2>
        <progress
          max={5}
          value={step + 1}
          className="mt-2 h-1 w-full accent-indigo-400"
        />
      </header>
      <div hidden={step !== 0} className="grid gap-3 sm:grid-cols-2">
        <label>
          Scrim name
          <input
            name="name"
            required={step === 0}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Date
          <input
            name="date"
            type="date"
            required={step === 0}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <div hidden={step !== 0} className="grid gap-3 sm:grid-cols-2">
        <label>
          Team count
          <input
            name="team_count"
            type="number"
            min={1}
            max={12}
            step={1}
            required={step === 0}
            value={count || ""}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <label>
          Matches
          <input
            name="matches"
            type="number"
            min={1}
            step={1}
            required={step === 0}
            value={matches || ""}
            onChange={(e) => setMatches(Number(e.target.value))}
          />
        </label>
      </div>
      <input
        type="hidden"
        name="teams"
        value={teams.slice(0, count).join("\n")}
      />
      <div hidden={step !== 2} className="grid gap-3">
        <label>
          Paste slot list
          <textarea
            rows={5}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            placeholder={"1. Team Alpha\n2. Team Bravo"}
          />
        </label>
        <button
          type="button"
          className="secondary justify-self-start"
          onClick={() => {
            const slots = parseSlotList(pasted);
            const errors = validateSlots(slots, 12);
            setMessage(errors.join(" "));
            if (errors.length) return;
            setCount(slots.length);
            setShowTeams(false);
            setTeams(
              Array.from(
                { length: 12 },
                (_, index) => slots[index]?.name ?? "",
              ),
            );
          }}
        >
          Fill team slots
        </button>
        <details
          open={showTeams}
          onToggle={(event) => setShowTeams(event.currentTarget.open)}
          className="settings-disclosure"
        >
          <summary>
            {teams.slice(0, count).filter(Boolean).length} of {count} teams
            added · Enter or edit teams
          </summary>
          <div className="mt-3 space-y-3">
            {Array.from({ length: Math.min(12, count) }, (_, i) => (
              <div key={i} className="grid items-end gap-2 sm:grid-cols-2">
                <label>
                  Team {i + 1}
                  <input
                    value={teams[i]}
                    onChange={(e) =>
                      setTeams((current) =>
                        current.map((team, j) =>
                          j === i ? e.target.value : team,
                        ),
                      )
                    }
                    maxLength={80}
                  />
                </label>
                <label>
                  Optional logo
                  <input
                    className="text-sm"
                    name={`logo-${i}`}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                  />
                </label>
              </div>
            ))}
          </div>
        </details>
        <details className="settings-disclosure">
          <summary>More ways to add teams</summary>
          <label className="mt-3">
            Import Excel (.xlsx)
            <input
              type="file"
              accept=".xlsx"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 2 * 1024 * 1024)
                    throw Error("Choose a spreadsheet under 2 MB.");
                  const { default: read } =
                    await import("read-excel-file/browser");
                  const sheets = await read(file);
                  const rows = sheets[0]?.data ?? [];
                  const names = rows.flatMap(([value], index) =>
                    typeof value === "string" &&
                    !(
                      index === 0 && /^(team( name)?|name)$/i.test(value.trim())
                    )
                      ? [value.trim()]
                      : [],
                  );
                  const errors = validateSlots(
                    names.map((name, index) => ({ name, number: index + 1 })),
                    12,
                  );
                  if (!names.length || errors.length)
                    throw Error(
                      errors.join(" ") ||
                        "Put the team names in the first column.",
                    );
                  setCount(names.length);
                  setTeams(
                    Array.from(
                      { length: 12 },
                      (_, index) => names[index] ?? "",
                    ),
                  );
                  setMessage("");
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : "Could not read the spreadsheet.",
                  );
                }
              }}
            />
          </label>
          <p className="mt-2 text-sm text-slate-400">
            Put one team name per row in the first column.
          </p>
        </details>
      </div>
      <div hidden={step !== 1} className="space-y-3">
        <label>
          Scoring preset
          <select
            value={custom ? "custom" : "default"}
            onChange={(event) => setCustom(event.target.value === "custom")}
          >
            <option value="default">Default scoring</option>
            <option value="custom">Custom scoring</option>
          </select>
        </label>
        {!custom && (
          <p className="text-sm text-slate-400">
            1 point per elimination · 0 placement points
          </p>
        )}
        <div hidden={!custom} className="space-y-3">
          <label>
            Points per kill
            <input
              name="multiplier"
              disabled={!custom}
              type="number"
              min={0}
              step="any"
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
              required={custom && step === 1}
            />
          </label>
          <fieldset>
            <legend className="mb-2 font-semibold">Placement points</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {Array.from({ length: 12 }, (_, i) => (
                <label key={i}>
                  Place {i + 1}
                  <input
                    name={`p${i + 1}`}
                    disabled={!custom}
                    type="number"
                    value={placement[i]}
                    onChange={(event) => {
                      const value = event.target.value;
                      setPlacement((current) =>
                        current.map((points, index) =>
                          i === index ? value : points,
                        ),
                      );
                    }}
                    step={1}
                    required={custom && step === 1}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      {!custom && (
        <>
          <input type="hidden" name="multiplier" value="1" />
          {Array.from({ length: 12 }, (_, index) => (
            <input key={index} type="hidden" name={`p${index + 1}`} value="0" />
          ))}
        </>
      )}
      <div hidden={step !== 3}>
        <SetupRosters
          key={JSON.stringify(teams.slice(0, count))}
          teams={teams.slice(0, count)}
        />
      </div>
      {step === 4 && (
        <div className="space-y-2">
          <p className="font-bold">{name}</p>
          <p className="text-sm text-slate-300">
            {date} · {count} teams · {matches} matches ·{" "}
            {custom ? multiplier : "1"} point(s) per kill
          </p>
          <ul className="text-sm text-slate-300">
            {teams.slice(0, count).map((team, i) => (
              <li key={i}>{team}</li>
            ))}
          </ul>
        </div>
      )}
      {message && (
        <p role="alert" className="text-amber-200">
          {message}
        </p>
      )}
      <div className="flex justify-between gap-2 border-t border-zinc-800 pt-4">
        {step > 0 && (
          <button
            className="secondary"
            type="button"
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
        )}
        <button className="action ml-auto" type="submit">
          {step === 4 ? "Create scrim" : "Continue"}
        </button>
      </div>
    </form>
  );
}
