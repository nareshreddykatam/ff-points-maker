"use client";

import { useState } from "react";
import {
  compareResults,
  mergeScreenGroups,
  type ScreenRead,
} from "@/lib/events/layout-evidence";

export function LayoutReview({ kind }: { kind: ScreenRead["kind"] }) {
  const [reads, setReads] = useState<ScreenRead[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pairs =
    kind === "result"
      ? reads.flatMap((first, i) =>
          reads.slice(i + 1).flatMap((second, j) => {
            const evidence = compareResults(first, second);
            return evidence.supportingGroups >= 2
              ? [{ first: i + 1, second: i + j + 2, ...evidence }]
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
          placement groups.
          {pair.conflictingGroups > 0 &&
            " Check conflicting kills before merging."}
        </p>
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
                    ? "Conflicting names"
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
