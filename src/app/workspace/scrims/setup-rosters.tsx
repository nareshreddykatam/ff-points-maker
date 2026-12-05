"use client";
import { recognitionEnabled } from "@/lib/events/recognition-feature";

import { useState } from "react";
import {
  mergeScreenGroups,
  type ScreenRead,
} from "@/lib/events/layout-evidence";

export function SetupRosters({ teams }: { teams: string[] }) {
  const [names, setNames] = useState<Record<number, string[]>>({});
  const [confirmed, setConfirmed] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function readLobby(files: File[]) {
    setBusy(true);
    try {
      const { readFreeFireScreen } = await import("@/lib/events/ocr-layout");
      const scans: ScreenRead[] = [];
      for (const [index, file] of files.entries()) {
        scans.push(
          await readFreeFireScreen(file, "lobby", () => {
            setStatus(
              `Reading lobby screenshot ${index + 1} of ${files.length}…`,
            );
          }),
        );
      }
      const groups = mergeScreenGroups(scans, "lobby");
      setNames((current) => {
        const next = { ...current };
        for (const group of groups) {
          if (!confirmed[group.number]) {
            next[group.number] = Array.from(
              { length: 6 },
              (_, index) =>
                next[group.number]?.[index] ||
                group.players[index]?.name.value?.text ||
                "",
            );
          }
        }
        return next;
      });
      setStatus(
        "Check the suggested names against your screenshots. Add any missing names by hand.",
      );
    } catch {
      setStatus(
        "Could not read the lobby screenshots. Try again or enter players by hand.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {recognitionEnabled && (
        <label>
          Upload lobby screenshots
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            disabled={busy}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (
                files.length > 6 ||
                files.some((file) => file.size > 10 * 1024 * 1024)
              ) {
                setStatus("Choose up to six screenshots, each under 10 MB.");
              } else if (files.length) {
                void readLobby(files);
              }
              event.target.value = "";
            }}
          />
        </label>
      )}
      <p className="text-sm text-slate-400" role="status">
        {status || "You can also register players after creating the scrim."}
      </p>
      <div className="space-y-2">
        {teams.map((team, index) => {
          const slot = index + 1;
          const players = names[slot] ?? Array<string>(6).fill("");
          return (
            <details key={team} className="settings-disclosure">
              <summary>
                {slot}. {team}
                {confirmed[slot] ? " · Confirmed" : ""}
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {players.map((name, position) => (
                  <label key={position}>
                    {position < 4
                      ? `Player ${position + 1}`
                      : `Substitute ${position - 3}`}
                    <input
                      value={name}
                      maxLength={80}
                      disabled={busy}
                      onChange={(event) => {
                        const value = event.target.value;
                        setNames((current) => ({
                          ...current,
                          [slot]: players.map((item, i) =>
                            i === position ? value : item,
                          ),
                        }));
                        setConfirmed((current) => ({
                          ...current,
                          [slot]: false,
                        }));
                      }}
                    />
                  </label>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={busy || !players.some((name) => name.trim())}
                  checked={!!confirmed[slot]}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setConfirmed((current) => ({
                      ...current,
                      [slot]: checked,
                    }));
                  }}
                />
                I verified this roster
              </label>
              {confirmed[slot] && (
                <input
                  type="hidden"
                  name={`setup-roster-${slot}`}
                  value={JSON.stringify(players)}
                />
              )}
            </details>
          );
        })}
      </div>
    </div>
  );
}
