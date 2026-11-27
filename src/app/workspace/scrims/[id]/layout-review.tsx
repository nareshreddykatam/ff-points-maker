"use client";

import { LobbyRosterCard, type LobbySlot } from "./lobby-roster-card";
import { useState } from "react";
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
  confirmPair,
}: {
  kind: ScreenRead["kind"];
  match?: number;
  confirmPair?: (files: File[]) => Promise<void>;
  lobby?: { group: string; slots: LobbySlot[] };
}) {
  const [batchVersion, setBatchVersion] = useState(0);
  const [sources, setSources] = useState<File[]>([]);
  const [reads, setReads] = useState<ScreenRead[]>([]);
  const [status, setStatus] = useState("");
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
      for (const [index, file] of files.slice(0, 20).entries()) {
        batch.push(
          await readFreeFireScreen(file, kind, (message) =>
            setStatus(
              `${index + 1}/${Math.min(files.length, 20)} · ${message}`,
            ),
          ),
        );
      }
      setReads(batch);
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
          ? "Read lobby screenshot slots"
          : "Compare scoreboard crops for one match"}
      </summary>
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
      {pairs.map((pair) => (
        <p
          key={pair.first + "-" + pair.second}
          className="text-sm text-slate-300"
        >
          Images {pair.first} and {pair.second} share {pair.supportingGroups}{" "}
          OCR placement groups.{" "}
          {pair.shape &&
            `Visual score crops: ${pair.shape.close}/${pair.shape.comparable}.`}
          {pair.conflictingGroups > 0 &&
            " Check conflicting kills before merging."}
          {confirmPair && (
            <button
              type="button"
              className="secondary ml-2"
              onClick={() =>
                void confirmPair([
                  sources[pair.first - 1],
                  sources[pair.second - 1],
                ])
              }
            >
              Confirm pair for match {match}
            </button>
          )}
        </p>
      ))}
      {lobby &&
        (reads.length > 0 || lobby.slots.some((slot) => slot.linked)) &&
        lobby.slots.map((slot) => (
          <LobbyRosterCard
            key={slot.id + "-" + batchVersion}
            group={lobby.group}
            slot={slot}
            candidates={
              groups
                .find((g) => g.number === slot.number)
                ?.players.map((p) => p.name.value?.text ?? "") ?? []
            }
            alternatives={
              groups
                .find((g) => g.number === slot.number)
                ?.players.map((p) =>
                  p.name.candidates.map((name) => name.text),
                ) ?? []
            }
          />
        ))}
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
