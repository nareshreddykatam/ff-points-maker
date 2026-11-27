"use client";

import { LobbyRosterCard, type LobbySlot } from "./lobby-roster-card";
import type { NameDiagnostic } from "@/lib/events/ocr-layout";
import { useRef, useState } from "react";
import {
  compareResults,
  compareEliminationShapes,
  mergeScreenGroups,
  type ScreenRead,
} from "@/lib/events/layout-evidence";

export function LayoutReview({
  kind,
  lobby,
  match,
  matchCount,
  confirmPair,
}: {
  kind: ScreenRead["kind"];
  match?: number;
  matchCount?: number;
  confirmPair?: (
    files: File[],
    scans: ScreenRead[],
    target: number,
  ) => Promise<void>;
  lobby?: { group: string; slots: LobbySlot[] };
}) {
  const rosterForms = useRef<HTMLDivElement>(null);
  const [batchVersion, setBatchVersion] = useState(0);
  const [sources, setSources] = useState<File[]>([]);
  const [reads, setReads] = useState<ScreenRead[]>([]);
  const [status, setStatus] = useState("");
  const [collectDiagnostics, setCollectDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState<
    (NameDiagnostic & { capture: number })[]
  >([]);
  const [targetByPair, setTargetByPair] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const pairs =
    kind === "result"
      ? reads.flatMap((first, i) =>
          reads.slice(i + 1).flatMap((second, j) => {
            const evidence = compareResults(first, second);
            const shape = compareEliminationShapes(first, second);
            const strong =
              shape &&
              shape.comparable >= 15 &&
              shape.close >= Math.max(13, Math.ceil(shape.comparable * 0.8));
            return strong || (!shape && evidence.supportingGroups >= 2)
              ? [{ first: i + 1, second: i + j + 2, ...evidence, shape }]
              : [];
          }),
        )
      : [];
  const groups = mergeScreenGroups(reads, kind);
  async function process(files: File[]) {
    setBusy(true);
    try {
      const { readFreeFireScreen } = await import("@/lib/events/ocr-layout");
      const batch: ScreenRead[] = [];
      const audit: (NameDiagnostic & { capture: number })[] = [];
      for (const [index, file] of files.slice(0, 20).entries()) {
        batch.push(
          await readFreeFireScreen(
            file,
            kind,
            (message) =>
              setStatus(
                `${index + 1}/${Math.min(files.length, 20)} · ${message}`,
              ),
            kind === "lobby"
              ? (entry) => audit.push({ ...entry, capture: index + 1 })
              : undefined,
          ),
        );
      }
      setReads(batch);
      setDiagnostics(audit);
      setSources(files.slice(0, 20));
      setBatchVersion((value) => value + 1);
      setStatus("Recognition complete. Check missing and conflicting fields.");
    } catch {
      setStatus("Could not read this batch. Try the screenshots again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer font-bold">
        {kind === "lobby"
          ? "Upload lobby screenshots"
          : "Find matching screenshots"}
      </summary>
      {kind === "lobby" && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm">Advanced</summary>
          <label className="mt-3 flex gap-2 items-center">
            <input
              type="checkbox"
              checked={collectDiagnostics}
              disabled={busy}
              onChange={(event) => setCollectDiagnostics(event.target.checked)}
            />
            Collect private name crop diagnostics
          </label>
        </details>
      )}
      {collectDiagnostics && diagnostics.length > 0 && (
        <button
          type="button"
          className="secondary mt-3"
          onClick={() => {
            const file = new Blob([JSON.stringify(diagnostics, null, 2)], {
              type: "application/json",
            });
            const url = URL.createObjectURL(file);
            const link = document.createElement("a");
            link.href = url;
            link.download = "ff-lobby-name-diagnostics.json";
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 30000);
          }}
        >
          Download name crop diagnostics
        </button>
      )}
      <label className="mt-3 block">
        {kind === "lobby"
          ? "Lobby screenshots"
          : "Scoreboards for the same match"}
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void process(files);
          }}
        />
      </label>
      <p role="status" className="text-sm text-slate-300">
        {status}
      </p>
      {reads.length > 0 && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(reads)], { type: "application/json" }),
            );
            const link = document.createElement("a");
            link.href = url;
            link.download = "ff-recognition-evidence.json";
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 30000);
          }}
        >
          Export recognition evidence
        </button>
      )}
      {pairs.map((pair) => (
        <p
          key={pair.first + "-" + pair.second}
          className="text-sm text-slate-300"
        >
          Images {pair.first} and {pair.second} share {pair.supportingGroups}{" "}
          OCR placement groups.{" "}
          {pair.shape &&
            `Matching screenshot areas: ${pair.shape.close}/${pair.shape.comparable}.`}
          {pair.conflictingGroups > 0 &&
            " Check conflicting kills before merging."}
          {confirmPair && (
            <span className="ml-2 inline-flex items-center gap-2">
              {matchCount && (
                <label>
                  Match for images {pair.first} and {pair.second}
                  <input
                    type="number"
                    min={1}
                    max={matchCount}
                    step={1}
                    value={
                      targetByPair[pair.first + "-" + pair.second] ?? match ?? 1
                    }
                    onChange={(event) =>
                      setTargetByPair((values) => ({
                        ...values,
                        [pair.first + "-" + pair.second]: Number(
                          event.target.value,
                        ),
                      }))
                    }
                  />
                </label>
              )}
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const target =
                    targetByPair[pair.first + "-" + pair.second] ?? match ?? 1;
                  if (
                    !Number.isSafeInteger(target) ||
                    target < 1 ||
                    (matchCount && target > matchCount)
                  ) {
                    setStatus("Choose a scheduled match number.");
                    return;
                  }
                  void confirmPair(
                    [sources[pair.first - 1], sources[pair.second - 1]],
                    [reads[pair.first - 1], reads[pair.second - 1]],
                    target,
                  );
                }}
              >
                Confirm pair for match{" "}
                {targetByPair[pair.first + "-" + pair.second] ?? match}
              </button>
            </span>
          )}
        </p>
      ))}
      {lobby &&
        (reads.length > 0 || lobby.slots.some((slot) => slot.linked)) && (
          <div ref={rosterForms} className="grid gap-3">
            <div className="sticky top-0 z-10 bg-slate-950 p-2">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const selected =
                    rosterForms.current?.querySelectorAll<HTMLInputElement>(
                      'form[data-lobby-roster] input[name="reviewed"]:checked',
                    );
                  if (!selected?.length) {
                    setStatus(
                      "Check each roster you have reviewed before saving.",
                    );
                    return;
                  }
                  selected.forEach((check) => check.form?.requestSubmit());
                }}
              >
                Save checked rosters
              </button>
            </div>
            {lobby.slots.map((slot) => (
              <LobbyRosterCard
                key={slot.id + "-" + batchVersion}
                group={lobby.group}
                slot={slot}
                candidates={
                  groups
                    .find((g) => g.number === slot.number)
                    ?.players.map((p) => p.name.value?.text ?? "") ?? []
                }
                crops={Array.from(
                  { length: 4 },
                  (_, i) =>
                    diagnostics.find(
                      (entry) =>
                        entry.slot === slot.number && entry.position === i + 1,
                    )?.original,
                )}
                alternatives={
                  groups
                    .find((g) => g.number === slot.number)
                    ?.players.map((p) =>
                      p.name.candidates.map((name) => name.text),
                    ) ?? []
                }
              />
            ))}
          </div>
        )}
      {groups.map(({ number, players }) => (
        <details
          className="mt-2 rounded border border-slate-800 p-2"
          key={number}
        >
          <summary>
            {kind === "lobby" ? "Slot" : "Placement"} {number} ·{" "}
            {players.filter(({ name }) => name.value).length} names read
          </summary>
          <ol className="grid gap-2 p-2">
            {players.map(({ name, kills }, i) => (
              <li key={i}>
                {name.value?.text ??
                  (name.candidates.length
                    ? "Conflicting names · " +
                      name.candidates
                        .map((candidate) => candidate.text)
                        .join(" / ")
                    : "Name missing")}
                {kind === "result" &&
                  " · " +
                    (kills.value?.text ??
                      (kills.candidates.length
                        ? "Conflicting kills"
                        : "Kills missing"))}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </details>
  );
}
