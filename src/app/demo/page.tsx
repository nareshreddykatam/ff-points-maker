"use client";

import { useEffect, useState } from "react";
import { parseSlotList, validateSlots } from "@/lib/events/slot-list";
import {
  compareEliminationShapes,
  mergeScreenGroups,
  type ScreenRead,
} from "@/lib/events/layout-evidence";

const storageKey = "ffpm-public-demo-v1";
const placementPoints = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const sample = ["Alpha", "Bravo", "Charlie", "Delta"];
type Score = { place: string; kills: string };
const blank = (): Score => ({ place: "", kills: "" });

export default function PublicDemo() {
  const [teams, setTeams] = useState(sample);
  const [source, setSource] = useState(
    sample.map((team, i) => i + 1 + ". " + team).join("\n"),
  );
  const [scores, setScores] = useState<Score[]>(sample.map(blank));
  const [message, setMessage] = useState("");
  const [reads, setReads] = useState<ScreenRead[]>([]);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (
          Array.isArray(saved?.teams) &&
          saved.teams.length > 0 &&
          saved.teams.length <= 12 &&
          saved.teams.every(
            (name: unknown) => typeof name === "string" && name.length <= 80,
          ) &&
          Array.isArray(saved.scores) &&
          saved.scores.length === saved.teams.length
        ) {
          setTeams(saved.teams);
          setSource(
            saved.teams
              .map((team: string, i: number) => i + 1 + ". " + team)
              .join("\n"),
          );
          setScores(saved.scores);
        }
      } catch {}
      setReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ teams, scores }));
      } catch {}
    }
  }, [ready, scores, teams]);
  const entries = teams.flatMap((name, index) => {
    const { place, kills } = scores[index] ?? blank();
    const rank = Number(place),
      rawKills = Number(kills);
    if (!/^(?:[1-9]|1[0-2])$/.test(place) || !/^\d{1,3}$/.test(kills))
      return [];
    const points = placementPoints[rank - 1];
    return [{ name, rank, rawKills, points, total: points + rawKills }];
  });
  const duplicate =
    new Set(entries.map((row) => row.rank)).size !== entries.length;
  const standings = duplicate
    ? []
    : entries.sort(
        (a, b) =>
          b.total - a.total ||
          b.rawKills - a.rawKills ||
          Number(b.rank === 1) - Number(a.rank === 1) ||
          b.points - a.points ||
          a.name.localeCompare(b.name, "en"),
      );
  const groups = mergeScreenGroups(reads, "result");

  async function inspect(files: File[]) {
    if (busy || !files.length) return;
    if (
      files.length > 6 ||
      files.some(
        (file) =>
          file.size > 4_000_000 ||
          !["image/jpeg", "image/png", "image/webp"].includes(file.type),
      )
    ) {
      setMessage("Choose up to six PNG, JPEG or WebP files under 4 MB each.");
      return;
    }
    setBusy(true);
    setReads([]);
    try {
      const { readFreeFireScreen } = await import("@/lib/events/ocr-layout");
      const batch: ScreenRead[] = [];
      for (const [i, file] of files.entries()) {
        const bitmap = await createImageBitmap(file);
        const pixels = bitmap.width * bitmap.height;
        bitmap.close();
        if (pixels > 12_000_000)
          throw Error("Images must be under 12 megapixels.");
        batch.push(
          await readFreeFireScreen(file, "result", (text) =>
            setMessage(i + 1 + "/" + files.length + " · " + text),
          ),
        );
      }
      if (
        batch.slice(1).some((scan) => {
          const shape = compareEliminationShapes(batch[0], scan);
          return (
            !shape ||
            shape.comparable < 15 ||
            shape.close < Math.max(13, Math.ceil(shape.comparable * 0.8))
          );
        })
      ) {
        setMessage(
          "These screenshots could not be confirmed as the same match. Review one screenshot at a time.",
        );
        return;
      }
      setReads(batch);
      setMessage(
        "Recognition complete. Compare candidates against the original before using them.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not process the screenshots.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-lime-300">
          Public beta
        </p>
        <h1 className="mt-2 text-4xl font-black">FF Points Maker</h1>
        <p className="mt-2 text-slate-300">
          Try a match with demo teams. Edits stay in this browser. Screenshots
          are processed on your device.
        </p>
      </header>
      <section className="panel grid gap-3">
        <h2 className="text-xl font-bold">Team slots</h2>
        <label>
          Paste slot list{" "}
          <textarea
            rows={4}
            maxLength={1500}
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </label>
        <button
          className="action justify-self-start"
          onClick={() => {
            const slots = parseSlotList(source);
            const errors = validateSlots(slots, 12);
            if (errors.length) {
              setMessage(errors.join(" "));
              return;
            }
            setTeams(slots.map((slot) => slot.name));
            setScores(slots.map(blank));
            setMessage("Team slots loaded.");
          }}
        >
          Load team slots
        </button>
      </section>
      <section className="panel space-y-3">
        <h2 className="text-xl font-bold">Result screenshot review</h2>
        <label>
          Choose screenshots for one match
          <input
            type="file"
            multiple
            disabled={busy}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void inspect(files);
            }}
          />
        </label>
        {groups.map((group) => (
          <details
            key={group.number}
            className="rounded border border-slate-700 p-2"
          >
            <summary>Placement {group.number}</summary>
            <ul className="mt-2 space-y-1">
              {group.players.map(({ name, kills }, i) => (
                <li key={i}>
                  {name.value?.text ??
                    (name.candidates.length
                      ? "Name needs review"
                      : "Name missing")}{" "}
                  ·{" "}
                  {kills.value?.text ??
                    (kills.candidates.length
                      ? "Kills need review"
                      : "Kills missing")}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
      {message && <p role="status">{message}</p>}
      <section className="panel space-y-3">
        <h2 className="text-xl font-bold">Match results</h2>
        <p className="text-sm text-slate-300">
          Enter a unique placement and total kills for each team to calculate
          demo standings.
        </p>
        {teams.map((name, i) => (
          <fieldset
            key={i}
            className="grid grid-cols-2 gap-2 rounded border border-slate-700 p-3 sm:grid-cols-3"
          >
            <legend className="font-bold">{name}</legend>
            <label>
              Placement
              <input
                aria-label={name + " placement"}
                type="number"
                min={1}
                max={12}
                value={scores[i]?.place ?? ""}
                onChange={(e) =>
                  setScores((rows) =>
                    rows.map((row, j) =>
                      j === i ? { ...row, place: e.target.value } : row,
                    ),
                  )
                }
              />
            </label>
            <label>
              Kills
              <input
                aria-label={name + " kills"}
                type="number"
                min={0}
                max={999}
                value={scores[i]?.kills ?? ""}
                onChange={(e) =>
                  setScores((rows) =>
                    rows.map((row, j) =>
                      j === i ? { ...row, kills: e.target.value } : row,
                    ),
                  )
                }
              />
            </label>
          </fieldset>
        ))}
      </section>
      <section className="panel space-y-2">
        <h2 className="text-xl font-bold">Demo standings</h2>
        {duplicate && (
          <p role="alert">
            Resolve duplicate placements to calculate standings.
          </p>
        )}
        {!duplicate && !standings.length && (
          <p>Enter a placement and kills to calculate points.</p>
        )}
        <ol className="space-y-2">
          {standings.map((row, i) => (
            <li key={row.name}>
              {i + 1}. {row.name} · {row.total} pts · {row.rawKills} kills
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="action"
          disabled={standings.length !== teams.length}
          onClick={() => {
            const paper = document.createElement("canvas");
            paper.width = 1200;
            paper.height = 280 + standings.length * 60;
            const ctx = paper.getContext("2d");
            if (!ctx) return;
            ctx.fillStyle = "#111827";
            ctx.fillRect(0, 0, paper.width, paper.height);
            ctx.fillStyle = "#bef264";
            ctx.font = "700 26px system-ui";
            ctx.fillText("FF POINTS MAKER · PUBLIC BETA", 64, 65);
            ctx.fillStyle = "#fff";
            ctx.font = "700 54px system-ui";
            ctx.fillText("Demo match standings", 64, 135);
            standings.forEach((row, i) => {
              const y = 220 + i * 60;
              ctx.fillStyle = "#253047";
              ctx.fillRect(60, y - 40, 1080, 50);
              ctx.fillStyle = "#fff";
              ctx.font = "600 28px system-ui";
              ctx.fillText(i + 1 + ".  " + row.name, 80, y - 6, 720);
              ctx.fillStyle = "#bef264";
              ctx.fillText(
                row.total + " pts · " + row.rawKills + " kills",
                860,
                y - 6,
                255,
              );
            });
            paper.toBlob((blob) => {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "ffpm-demo-standings.png";
              link.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 30000);
            }, "image/png");
          }}
        >
          Download demo PNG
        </button>
      </section>
    </main>
  );
}
