"use client";
import { useState, type FormEvent } from "react";

import { parseSlotList, validateSlots } from "@/lib/events/slot-list";

const steps = ["Details", "Format", "Teams", "Scoring", "Review"];
export function ScrimWizard({
  action,
}: {
  action: (form: FormData) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [matches, setMatches] = useState(1);
  const [count, setCount] = useState(2);
  const [teams, setTeams] = useState<string[]>(Array(12).fill(""));
  const [multiplier, setMultiplier] = useState("1");
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState("");
  function next(event: FormEvent<HTMLFormElement>) {
    if (step === 4) return;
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
      className="panel space-y-4"
      id="create-scrim"
    >
      <header>
        <p className="text-xs text-indigo-300">Step {step + 1} of 5</p>
        <h2 className="text-xl font-bold">Create scrim · {steps[step]}</h2>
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
      <div hidden={step !== 1} className="grid gap-3 sm:grid-cols-2">
        <label>
          Teams
          <input
            name="team_count"
            type="number"
            min={1}
            max={12}
            step={1}
            required={step === 1}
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
            required={step === 1}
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
        {Array.from({ length: Math.min(12, count) }, (_, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-2">
            <label>
              Team {i + 1}
              <input
                value={teams[i]}
                required={step === 2}
                onChange={(e) =>
                  setTeams((current) =>
                    current.map((team, j) => (j === i ? e.target.value : team)),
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
      <div hidden={step !== 3} className="space-y-3">
        <label>
          Points per kill
          <input
            name="multiplier"
            type="number"
            min={0}
            step="any"
            value={multiplier}
            onChange={(e) => setMultiplier(e.target.value)}
            required={step === 3}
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
                  type="number"
                  defaultValue={0}
                  step={1}
                  required={step === 3}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {step === 4 && (
        <div className="space-y-2">
          <p className="font-bold">{name}</p>
          <p className="text-sm text-slate-300">
            {date} · {count} teams · {matches} matches · {multiplier} point(s)
            per kill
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
      <div className="flex gap-2">
        {step > 0 && (
          <button
            className="secondary"
            type="button"
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
        )}
        <button className="action" type="submit">
          {step === 4 ? "Create scrim" : "Continue"}
        </button>
      </div>
    </form>
  );
}
