"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmLobbyRoster } from "../lobby-actions";

export type LobbySlot = {
  number: number;
  id: string;
  name: string;
  linked: boolean;
};

export function LobbyRosterCard({
  slot,
  group,
  candidates,
  alternatives,
  crops,
}: {
  slot: LobbySlot;
  group: string;
  candidates: string[];
  alternatives: string[][];
  crops: (string | undefined)[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      data-lobby-roster
      className="grid gap-2 rounded border border-slate-800 p-3"
      action={async (form) => {
        const names = Array.from({ length: 6 }, (_, i) =>
          String(form.get("player-" + i) ?? ""),
        );
        setBusy(true);
        try {
          const result = await confirmLobbyRoster(
            group,
            slot.number,
            slot.id,
            names,
          );
          setStatus(result.error ?? "Roster saved.");
          if (!result.error) router.refresh();
        } catch {
          setStatus("Could not save. Refresh and try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-semibold">
        Slot {slot.number} · {slot.name}
      </h3>
      {slot.linked ? (
        <p>Roster linked</p>
      ) : (
        <>
          {!alternatives.some((values) => values.length) && (
            <p className="text-sm text-amber-200">
              No readable lobby names for this slot.
            </p>
          )}
          <label>
            Paste player names, one per line
            <textarea
              rows={3}
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="secondary justify-self-start"
            onClick={(event) => {
              const names = paste
                .split(/\r?\n/)
                .map((name) => name.trim())
                .filter(Boolean);
              if (
                names.length < 4 ||
                names.length > 6 ||
                names.some((name) => name.length > 80)
              ) {
                setStatus(
                  "Paste four starters and up to two substitutes, one per line.",
                );
                return;
              }
              const form = event.currentTarget.form;
              names.forEach((name, index) => {
                const field = form?.elements.namedItem("player-" + index);
                if (field instanceof HTMLInputElement) field.value = name;
              });
              setStatus("Review pasted names before confirming.");
            }}
          >
            Fill roster from paste
          </button>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <label key={i}>
                {i < 4 ? "Player " + (i + 1) : "Substitute " + (i - 3)}
                {crops[i] && (
                  // eslint-disable-next-line @next/next/no-img-element -- local screenshot crop
                  <img
                    src={crops[i]}
                    alt={"Source crop for player " + (i + 1)}
                    className="my-1 max-w-full rounded"
                  />
                )}
                <input
                  name={"player-" + i}
                  aria-label={
                    i < 4 ? "Player " + (i + 1) : "Substitute " + (i - 3)
                  }
                  maxLength={80}
                  defaultValue={candidates[i] ?? ""}
                  list={
                    (alternatives[i]?.length ?? 0) > 1
                      ? slot.id + "-names-" + i
                      : undefined
                  }
                />
                {(alternatives[i]?.length ?? 0) > 1 && (
                  <>
                    <datalist id={slot.id + "-names-" + i}>
                      {alternatives[i].map((value) => (
                        <option key={value} value={value} />
                      ))}
                    </datalist>
                    <span className="text-xs text-amber-200">
                      Compare the suggested spellings with the screenshot.
                    </span>
                  </>
                )}
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="reviewed" required />I checked this
            slot and these names against the lobby.
          </label>
          <button className="action justify-self-start" disabled={busy}>
            Confirm roster
          </button>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </form>
  );
}
