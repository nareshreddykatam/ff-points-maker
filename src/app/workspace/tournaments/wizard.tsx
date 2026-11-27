"use client";
import { useState, type FormEvent } from "react";
type Round = {
  name: string;
  groups: number;
  capacity: number;
  matches: number;
  qualifiers: number;
};
type Organisation = { id: string; name: string };
const labels = [
  "Details",
  "Slots",
  "Rounds",
  "Groups and matches",
  "Qualification",
  "Scoring",
  "Roadmap preview",
  "Confirm",
];
const newRound = (): Round => ({
  name: "",
  groups: 1,
  capacity: 12,
  matches: 1,
  qualifiers: 0,
});

export function TournamentWizard({
  action,
  organisations,
  selected,
}: {
  action: (form: FormData) => Promise<void>;
  organisations: Organisation[];
  selected?: string;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [slots, setSlots] = useState(12);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [message, setMessage] = useState("");
  function update(index: number, draft: Partial<Round>) {
    setRounds((values) =>
      values.map((round, i) => (i === index ? { ...round, ...draft } : round)),
    );
  }
  function next(e: FormEvent<HTMLFormElement>) {
    if (step === 7) return;
    e.preventDefault();
    if (
      step === 4 &&
      rounds.some(
        (round, i) =>
          round.qualifiers > round.capacity ||
          (i === rounds.length - 1 && round.qualifiers !== 0),
      )
    ) {
      setMessage(
        "Qualifiers must fit the group. Set the final round to zero qualifiers.",
      );
      return;
    }
    setMessage("");
    setStep(step + 1);
  }
  return (
    <form
      id="create-tournament"
      action={action}
      onSubmit={next}
      className="panel space-y-4"
    >
      <header>
        <p className="text-xs text-indigo-300">Step {step + 1} of 8</p>
        <h1 className="page-title">Create tournament</h1>
        <h2 className="mt-2 text-lg font-semibold">{labels[step]}</h2>
        <progress
          max={8}
          value={step + 1}
          className="mt-2 h-1 w-full accent-indigo-400"
        />
      </header>
      <input type="hidden" name="roadmap" value={JSON.stringify(rounds)} />
      <div hidden={step !== 0} className="grid gap-3 sm:grid-cols-2">
        <label>
          Tournament name
          <input
            name="name"
            required={step === 0}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Workspace
          <select
            name="organisation"
            defaultValue={
              organisations.some((o) => o.id === selected) ? selected : ""
            }
          >
            <option value="">Personal workspace</option>
            {organisations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Start date
          <input name="date" type="date" required={step === 0} />
        </label>
        <label>
          End date
          <input name="end" type="date" />
        </label>
      </div>
      <div hidden={step !== 1}>
        <label>
          Registered slots
          <input
            type="number"
            min={1}
            max={2147483647}
            name="slots"
            value={slots || ""}
            required={step === 1}
            onChange={(e) => setSlots(Number(e.target.value))}
          />
        </label>
      </div>
      {step === 2 && (
        <div className="grid gap-3">
          {rounds.map((round, i) => (
            <div className="flex items-end gap-2" key={i}>
              <label className="grow">
                Round {i + 1} name
                <input
                  value={round.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  required
                  maxLength={80}
                />
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setRounds((values) => values.filter((_, j) => i !== j))
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            className="secondary justify-self-start"
            onClick={() => setRounds([...rounds, newRound()])}
            disabled={rounds.length >= 50}
          >
            Add round
          </button>
          {!rounds.length && (
            <p className="text-sm text-slate-400">
              You can create a draft and add rounds in its workspace.
            </p>
          )}
        </div>
      )}
      {step === 3 && (
        <div className="grid gap-3">
          {rounds.map((round, i) => (
            <fieldset
              key={i}
              className="grid gap-2 rounded-lg border border-slate-800 p-3 sm:grid-cols-3"
            >
              <legend>{round.name}</legend>
              {(["groups", "capacity", "matches"] as const).map((key) => (
                <label key={key}>
                  {key === "capacity" ? "Teams per group" : key}
                  <input
                    type="number"
                    min={1}
                    max={
                      key === "capacity"
                        ? 12
                        : key === "groups"
                          ? 500
                          : 2147483647
                    }
                    value={round[key]}
                    required
                    onChange={(e) =>
                      update(i, { [key]: Number(e.target.value) })
                    }
                  />
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      )}
      {step === 4 && (
        <div className="grid gap-3">
          {rounds.map((round, i) => (
            <label key={i}>
              {round.name} qualifiers per group
              <input
                type="number"
                min={0}
                max={round.capacity}
                value={round.qualifiers}
                required
                onChange={(e) =>
                  update(i, { qualifiers: Number(e.target.value) })
                }
              />
            </label>
          ))}
          <p className="text-sm text-slate-400">
            Connect source and destination groups in the roadmap before
            publishing.
          </p>
        </div>
      )}
      <div hidden={step !== 5} className="space-y-3">
        <label>
          Points per kill
          <input
            name="multiplier"
            type="number"
            min={0}
            step="any"
            defaultValue={1}
            required={step === 5}
          />
        </label>
        <fieldset>
          <legend>Placement points</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <label key={i}>
                Place {i + 1}
                <input
                  name={`p${i + 1}`}
                  type="number"
                  defaultValue={0}
                  required={step === 5}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {step === 6 && (
        <ol className="grid gap-2">
          {rounds.map((round, i) => (
            <li key={i} className="rounded-lg bg-slate-950/60 p-3">
              <strong>{round.name}</strong>
              <p className="text-sm text-slate-400">
                {round.groups} group(s) · {round.capacity} slots per group ·{" "}
                {round.matches} match(es) · {round.qualifiers} advance per group
              </p>
            </li>
          ))}
          {!rounds.length && <li>Add rounds after creating the draft.</li>}
        </ol>
      )}
      {step === 7 && (
        <p>
          <strong>{name}</strong> · {slots} registered slots · {rounds.length}{" "}
          configured rounds
        </p>
      )}
      {message && (
        <p role="alert" className="text-amber-200">
          {message}
        </p>
      )}
      <div className="flex gap-2">
        {step > 0 && (
          <button
            type="button"
            className="secondary"
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
        )}
        <button type="submit" className="action">
          {step === 7 ? "Create tournament" : "Continue"}
        </button>
      </div>
    </form>
  );
}
