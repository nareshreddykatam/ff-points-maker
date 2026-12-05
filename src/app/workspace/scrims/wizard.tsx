"use client";
import { useEffect, useState, type FormEvent } from "react";

import { EventScoringSettings } from "@/components/event-scoring-settings";
import { SetupRosters } from "./setup-rosters";
import { parseSlotList, validateSlots } from "@/lib/events/slot-list";

const steps = [
  "Basic details",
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
  const [showTeams, setShowTeams] = useState(false);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [matches, setMatches] = useState(1);
  const [count, setCount] = useState(2);
  const [teams, setTeams] = useState<string[]>(Array(12).fill(""));
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = window.setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
        if (saved) {
          setStep(
            Math.max(
              0,
              Math.min(
                saved.wizardVersion === 2 ? saved.step : saved.step - 1,
                2,
              ),
            ),
          );
          setName(saved.name);
          setDate(saved.date);
          setMatches(saved.matches);
          setCount(saved.count);
          setTeams(saved.teams);
          setPasted(saved.pasted);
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
          wizardVersion: 2,
          step,
          name,
          date,
          matches,
          count,
          teams,
          pasted,
        }),
      );
    } catch {
      /* Ignore browser storage limitations. */
    }
  }, [ready, draftKey, step, name, date, matches, count, teams, pasted]);

  function next(event: FormEvent<HTMLFormElement>) {
    if (step === 3) {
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
      step === 1 &&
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
        <p className="text-xs text-indigo-300">
          Step {step + 1} of {steps.length}
        </p>
        <h1 className="page-title">Create scrim</h1>
        <h2 className="mt-2 text-lg font-semibold">{steps[step]}</h2>
        <progress
          max={steps.length}
          value={step + 1}
          className="mt-2 h-1 w-full accent-indigo-400"
        />
      </header>
      <div hidden={step !== 0} className="grid gap-3 sm:grid-cols-2">
        <label>
          Organiser name{" "}
          <input name="organiser" maxLength={120} autoComplete="organization" />
        </label>
        <label>
          Stage (optional){" "}
          <input name="stage" list="scrim-stages" maxLength={80} />
        </label>
        <datalist id="scrim-stages">
          {[
            "Daily Scrims",
            "Qualifiers",
            "Quarter Finals",
            "Semi Finals",
            "Grand Finals",
          ].map((stage) => (
            <option value={stage} key={stage} />
          ))}
        </datalist>
        <label>
          Time (IST, optional) <input name="time" type="time" />
        </label>
      </div>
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
          Date (optional)
          <input
            name="date"
            type="date"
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
      <div hidden={step !== 1} className="grid gap-3">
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
      <div hidden={step !== 2}>
        <SetupRosters
          key={JSON.stringify(teams.slice(0, count))}
          teams={teams.slice(0, count)}
        />
      </div>
      {step === 3 && (
        <div className="space-y-2">
          <p className="font-bold">{name}</p>
          <p className="text-sm text-slate-300">
            {date ? date + " · " : ""}
            {count} teams · {matches} matches
          </p>
          <ul className="text-sm text-slate-300">
            {teams.slice(0, count).map((team, i) => (
              <li key={i}>{team}</li>
            ))}
          </ul>
        </div>
      )}
      <EventScoringSettings active={step === 3} />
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
          {step === 3 ? "Create scrim" : "Continue"}
        </button>
      </div>
    </form>
  );
}
