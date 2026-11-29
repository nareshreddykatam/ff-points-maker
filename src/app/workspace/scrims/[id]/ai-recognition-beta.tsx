"use client";

import { useEffect, useRef, useState } from "react";
import {
  mergeScreenGroups,
  type ScreenRead,
} from "@/lib/events/layout-evidence";
import { canMergeBetaScreens } from "@/lib/events/beta-pairing";
import { proposeScoreboard } from "@/lib/events/scoreboard-proposals";
import { suggestPlayerIdentities } from "@/lib/events/player-identity";
import type { Candidate } from "@/lib/events/recognition";
import {
  buildAutomaticBetaDraft,
  compareBetaRows,
  scoreBetaDraft,
} from "@/lib/events/beta-scoring";
import { evaluateProvisionalGroups } from "@/lib/events/provisional-scoring";
import {
  changeMatchLineup,
  initialLineupConfirmation,
  initialMatchLineups,
  restoreMatchLineups,
  type SavedMatchPlayer,
} from "@/lib/events/match-lineup";

type Team = { id: string; name: string };
type Capture = {
  name: string;
  hash: string;
  screen: ScreenRead;
  detectorRows: number;
  numericReadings: number;
  timing: {
    preparationMs: number;
    ocrMs: number;
    modelMs: number;
    totalMs: number;
  };
};
type Edit = {
  team: string;
  rank: number;
  players: string[];
  kills: string[];
  reason: string;
  updatedAt?: string;
};
type Props = {
  draftKey: string;
  roster: Candidate[];
  teams: Team[];
  matchLineup: SavedMatchPlayer[];
  points: number[];
  multiplier: number;
  onSharedSave: (
    files: File[],
    scans: ScreenRead[],
    modelVersion?: string,
    reviewDraft?: {
      teamId: string;
      placement: number;
      note: string;
      players: { id: string; kills: number | null }[];
    }[],
    lineups?: Record<string, string[]>,
  ) => void | Promise<void>;
};
const empty = (rank: number): Edit => ({
  team: "",
  rank,
  players: ["", "", "", ""],
  kills: ["", "", "", ""],
  reason: "",
});
const allowed = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxSize = 10 * 1024 * 1024;
function fingerprint(data: ArrayBuffer) {
  return crypto.subtle
    .digest("SHA-256", data)
    .then((hash) =>
      Array.from(new Uint8Array(hash), (value) =>
        value.toString(16).padStart(2, "0"),
      ).join(""),
    );
}
function hasImageHeader(data: ArrayBuffer, mime: string) {
  const b = new Uint8Array(data, 0, Math.min(12, data.byteLength));
  if (mime === "image/jpeg")
    return b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (mime === "image/png")
    return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v);
  return (
    b.length === 12 &&
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  );
}

function rosterCacheSignature(roster: Candidate[]) {
  const value = JSON.stringify(
    roster
      .map((player) => ({
        id: player.id,
        teamId: player.teamId,
        ign: player.ign,
        aliases: [...(player.aliases ?? [])].sort(),
        slot: player.slot,
        substitute: !!player.substitute,
      }))
      .sort((a, b) => a.teamId.localeCompare(b.teamId) || a.slot - b.slot),
  );
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++)
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

function linked(captures: Capture[], roster: Candidate[]) {
  if (captures.length === 0) return false;
  return captures.every((a, i) =>
    captures.slice(i + 1).every((b) => {
      return canMergeBetaScreens(a.screen, b.screen, roster);
    }),
  );
}

export function AiRecognitionBeta(p: Props) {
  const [mode, setMode] = useState<"result" | "lobby">("result");
  const [files, setFiles] = useState<File[]>([]);
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [lobbyTemplates, setLobbyTemplates] = useState<ScreenRead[]>([]);
  const [completedFiles, setCompletedFiles] = useState<File[]>([]);
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [stage, setStage] = useState("");
  const [active, setActive] = useState(false);
  const [engine, setEngine] = useState("");
  const [duplicateCount, setDuplicateCount] = useState(0);
  const previewImage = useRef<HTMLImageElement>(null);
  const fullImage = useRef<HTMLImageElement>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [lens, setLens] = useState<{
    index: number;
    box: [number, number, number, number];
  } | null>(null);
  const [chosenCapture, setChosenCapture] = useState(0);
  const [lineupSelections, setLineupSelections] = useState<
    Record<string, string[]>
  >(() => initialMatchLineups(p.teams, p.roster, p.matchLineup));
  const [lineupConfirmed, setLineupConfirmed] = useState<Record<string, boolean>>(
    () => initialLineupConfirmation(p.teams, p.roster, p.matchLineup),
  );
  const [lobbyCacheStatus, setLobbyCacheStatus] = useState("");
  const abort = useRef<AbortController | null>(null);
  const selection = useRef(0);
  const fullscreen = useRef<HTMLDialogElement>(null);
  const key = "ff.ai-beta.v1." + p.draftKey;
  const rosterScope = p.draftKey.split(":").slice(0, 2).join(":");
  const rosterSignature = rosterCacheSignature(p.roster);
  const lobbyKey =
    "ff.ai-beta.v2.roster." + rosterScope + "." + rosterSignature;
  const legacyLobbyKey = key + ".lobby-templates";
  const roster = p.roster;
  const canMerge = linked(captures, roster);
  const selected = canMerge
    ? captures
    : captures.slice(chosenCapture, chosenCapture + 1);
  const screens = selected.map((c) => c.screen);
  const groups = mergeScreenGroups(screens, mode);
  const proposed =
    mode === "result"
      ? proposeScoreboard([...screens, ...lobbyTemplates], roster)
      : { teams: [], unmatched: [] };
  const provisionalGroups =
    mode === "result"
      ? evaluateProvisionalGroups(
          groups,
          proposed.teams,
          roster,
          p.teams,
          p.points,
          p.multiplier,
          lineupConfirmed,
        )
      : [];
  const provisionalScores = provisionalGroups.flatMap((result) =>
    result.provisional ? [result] : [],
  );
  const automaticEdits =
    mode === "result"
      ? buildAutomaticBetaDraft(
          proposed.teams.filter((proposal) => lineupConfirmed[proposal.teamId]),
          lineupSelections,
        )
      : {};
  const reviewedEdits: Record<number, Edit> = { ...automaticEdits, ...edits };
  const scores =
    mode === "result"
      ? scoreBetaDraft(
          reviewedEdits,
          groups,
          roster,
          p.teams,
          p.points,
          p.multiplier,
          lineupSelections,
          lineupConfirmed,
        )
      : [];
  const unresolved = groups
    .flatMap((g) => g.players)
    .filter(
      (r) => !r.name.value || (mode === "result" && !r.kills.value),
    ).length;
  const conflicts = groups
    .flatMap((g) => g.players)
    .filter(
      (r) =>
        r.name.status === "conflicting" || r.kills.status === "conflicting",
    ).length;

  useEffect(() => {
    let current = true;
    let templates: ScreenRead[] = [];
    let cacheStatus = "";
    try {
      const raw =
        localStorage.getItem(lobbyKey) ??
        localStorage.getItem(legacyLobbyKey);
      const stored: unknown = raw ? JSON.parse(raw) : [];
      const legacy = Array.isArray(stored);
      const payload =
        legacy
          ? { templates: stored as unknown[] }
          : stored && typeof stored === "object"
            ? (stored as {
                rosterSignature?: unknown;
                templates?: unknown;
              })
            : {};
      templates =
        (!payload.rosterSignature ||
          payload.rosterSignature === rosterSignature) &&
        Array.isArray(payload.templates)
          ? payload.templates.filter(
              (value: unknown): value is ScreenRead =>
                !!value &&
                typeof value === "object" &&
                (value as ScreenRead).kind === "lobby" &&
                Array.isArray((value as ScreenRead).groups),
            )
          : [];
      if (templates.length) {
        cacheStatus =
          "Registered roster evidence reused from this browser (" +
          templates.length +
          " lobby screenshot(s)).";
        if (legacy)
          localStorage.setItem(
            lobbyKey,
            JSON.stringify({
              rosterSignature,
              templates,
              savedAt: new Date().toISOString(),
            }),
          );
      }
    } catch {
      templates = [];
      cacheStatus = "Roster evidence cache could not be read.";
    }
    queueMicrotask(() => {
      if (current) {
        setLobbyTemplates(templates);
        setLobbyCacheStatus(cacheStatus);
      }
    });
    return () => {
      current = false;
    };
  }, [legacyLobbyKey, lobbyKey, rosterSignature]);

  useEffect(() => {
    const file = lens ? completedFiles[lens.index] : files[previewIndex];
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (previewImage.current) previewImage.current.src = url;
    if (fullImage.current) fullImage.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [files, completedFiles, previewIndex, lens]);

  function choose(list: File[]) {
    if (active) return;
    const accepted = list.filter(
      (file) => allowed.has(file.type) && file.size > 0 && file.size <= maxSize,
    );
    const chosen = accepted.slice(0, 6);
    const current = ++selection.current;
    setFiles(chosen);
    if (captures.length && !completedFiles.length && chosen.length) {
      void Promise.all(
        chosen.map(
          async (file) =>
            [await fingerprint(await file.arrayBuffer()), file] as const,
        ),
      )
        .then((entries) => {
          const originals = new Map(entries);
          const matching = captures.flatMap((capture) => {
            const file = originals.get(capture.hash);
            return file ? [file] : [];
          });
          if (
            selection.current === current &&
            matching.length === captures.length
          )
            setCompletedFiles(matching);
        })
        .catch(() => {});
    }
    setPreviewIndex(0);
    setLens(null);
    setStage(
      accepted.length !== list.length || list.length > 6
        ? "Selected up to six valid PNG, JPEG or WebP images under 10 MB each."
        : "",
    );
  }

  async function run() {
    if (!files.length || abort.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    abort.current = controller;
    setActive(true);
    setStage("Preparing screenshots");
    const output: Capture[] = [];
    const used: File[] = [];
    const seen = new Set<string>();
    let duplicates = 0,
      failures = 0,
      hybrid = 0;
    try {
      const { readFreeFireScreen } = await import("@/lib/events/ocr-layout");
      for (const [i, file] of files.entries()) {
        signal.throwIfAborted();
        const captureStarted = performance.now();
        let ocrMs = 0;
        let modelMs = 0;
        const data = await file.arrayBuffer();
        if (!hasImageHeader(data, file.type)) {
          failures++;
          continue;
        }
        const hash = await fingerprint(data);
        if (seen.has(hash)) {
          duplicates++;
          continue;
        }
        seen.add(hash);
        let bitmap: ImageBitmap | undefined;
        try {
          bitmap = await createImageBitmap(file);
          if (
            bitmap.width < 200 ||
            bitmap.height < 150 ||
            bitmap.width * bitmap.height > 12_000_000
          )
            throw Error("Image dimensions are outside the supported range.");
          setStage("Reading screenshot " + (i + 1) + " of " + files.length);
          const ocrStarted = performance.now();
          const screen = await readFreeFireScreen(file, mode, (message) => {
            signal.throwIfAborted();
            setStage(message);
          });
          ocrMs = Math.round(performance.now() - ocrStarted);
          signal.throwIfAborted();
          let detectorRows = 0,
            numericReadings = 0;
          if (mode === "result") {
            try {
              const modelStarted = performance.now();
              const { readWithBrowserModels } =
                await import("@/lib/events/onnx-browser");
              const result = await readWithBrowserModels(
                bitmap,
                screen,
                signal,
                setStage,
              );
              detectorRows = result.detectorRows;
              numericReadings = result.numericReadings;
              modelMs = Math.round(performance.now() - modelStarted);
              hybrid++;
            } catch {
              signal.throwIfAborted();
            }
          }
          output.push({
            name: file.name,
            hash,
            screen,
            detectorRows,
            numericReadings,
            timing: {
              preparationMs: Math.max(
                0,
                Math.round(
                  performance.now() - captureStarted - ocrMs - modelMs,
                ),
              ),
              ocrMs,
              modelMs,
              totalMs: Math.round(performance.now() - captureStarted),
            },
          });
          used.push(file);
        } catch {
          signal.throwIfAborted();
          failures++;
        } finally {
          bitmap?.close();
        }
      }
      signal.throwIfAborted();
      setCaptures(output);
      if (mode === "lobby") {
        const templates = output.map((capture) => capture.screen);
        setLobbyTemplates(templates);
        try {
          localStorage.setItem(
            lobbyKey,
            JSON.stringify({
              rosterSignature,
              templates,
              savedAt: new Date().toISOString(),
            }),
          );
          setLobbyCacheStatus(
            "Registered roster evidence saved for reuse (" +
              templates.length +
              " lobby screenshot(s)).",
          );
        } catch {
          setStage("Lobby templates could not be saved in this browser.");
        }
      }
      setCompletedFiles(used);
      setChosenCapture(0);
      setLens(null);
      setEdits({});
      setDuplicateCount(duplicates);
      setEngine(
        mode === "lobby"
          ? "Browser OCR"
          : hybrid
            ? "Browser OCR and ONNX (" +
              hybrid +
              " of " +
              output.length +
              " images)"
            : "Browser OCR only. Browser models were unavailable.",
      );
      setStage(
        output.length
          ? "Recognition finished. Review the evidence." +
              (failures ? " " + failures + " image(s) could not be read." : "")
          : "No images could be read. Check the file format or try manual entry.",
      );
    } catch {
      setStage(
        signal.aborted
          ? "Recognition cancelled. Your files are still selected."
          : "Recognition could not complete. Retry or use manual entry.",
      );
    } finally {
      abort.current = null;
      setActive(false);
    }
  }

  function edit(rank: number, fn: (entry: Edit) => Edit) {
    setEdits((current) => ({
      ...current,
      [rank]: {
        ...(() => {
          const updated = fn(
            current[rank] ?? automaticEdits[rank] ?? empty(rank),
          );
          return {
            ...updated,
            players: [...updated.players, "", "", "", ""].slice(0, 4),
            kills: [...updated.kills, "", "", "", ""].slice(0, 4),
          };
        })(),
        updatedAt: new Date().toISOString(),
      },
    }));
  }
  function loadProposed(rank: number) {
    const match = proposed.teams.find((x) => x.placement === rank);
    if (!match) return;
    const rows = groups.find((g) => g.number === rank)?.players ?? [];
    edit(rank, (previous) => ({
      ...previous,
      team: match.teamId,
      players: rows.map(
        (r) =>
          match.players.find(
            (x) => x.raw === r.name.value?.text && !x.uncertain,
          )?.player.id ?? "",
      ),
      kills: rows.map((r) => r.kills.value?.text ?? ""),
    }));
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Automatically detect placements, player names and kills from
        screenshots. Review detected results before using them.
      </p>
      <details>
        <summary>About AI Recognition</summary>
        <p className="mt-2 text-sm">
          This experimental Free Fire and Free Fire MAX workflow uses browser
          OCR and trained ONNX models where supported. Independent competitive
          accuracy has not been established. Files stay on this device unless
          you choose to send originals to shared review. Other visitors may have
          access to shared workspace data. Local draft saves contain
          observations and corrections. Select the originals again to view
          evidence after a refresh.
        </p>
      </details>
      <label className="block">
        Screenshot type{" "}
        <select
          disabled={active}
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as typeof mode);
            setLens(null);
            setCaptures([]);
            setCompletedFiles([]);
            setEdits({});
          }}
        >
          <option value="result">Match scoreboard</option>
          <option value="lobby">Lobby slots</option>
        </select>
      </label>
      <details>
        <summary>Match lineups · select the active players for each team</summary>
        <p className="mt-2 text-sm text-slate-400">
          Teams may register up to six players and select one to four who
          played this match. Registered substitutes are excluded by default.
          Select only confirmed active players; unselected players are not
          treated as zero-kill players. Lineups stay in this browser until you
          explicitly transfer the review.
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {p.teams.map((team) => {
            const selectedIds = lineupSelections[team.id] ?? [];
            const players = p.roster
              .filter((player) => player.teamId === team.id)
              .sort((a, b) => a.slot - b.slot);
            return (
              <fieldset
                key={team.id}
                className="rounded-lg border border-slate-800 p-3"
              >
                <legend className="px-1 font-bold">{team.name}</legend>
                {!players.length && (
                  <p className="text-sm text-slate-400">
                    No registered players.
                  </p>
                )}
                {players.map((player) => (
                  <label
                    key={player.id}
                    className="flex items-center gap-2 py-1"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(player.id)}
                      disabled={
                        active ||
                        (!selectedIds.includes(player.id) &&
                          selectedIds.length >= 4)
                      }
                      onChange={(event) => {
                        const next = changeMatchLineup(
                          lineupSelections,
                          team.id,
                          player.id,
                          event.target.checked,
                          p.roster,
                        );
                        if (!next) {
                          setStage("Select at most four distinct active players.");
                          return;
                        }
                        setLineupSelections(next);
                        setLineupConfirmed((current) => ({
                          ...current,
                          [team.id]: false,
                        }));
                        setEdits({});
                      }}
                    />
                    {player.ign}
                    {player.substitute ? " · Substitute" : ""}
                  </label>
                ))}
                <p className="mt-1 text-xs text-slate-400">
                  {selectedIds.length}/4 active players selected
                  {lineupConfirmed[team.id]
                    ? " · confirmed for this match"
                    : " · needs match confirmation"}
                </p>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={lineupConfirmed[team.id] ?? false}
                    disabled={active || !selectedIds.length}
                    onChange={(event) =>
                      setLineupConfirmed((current) => ({
                        ...current,
                        [team.id]: event.target.checked,
                      }))
                    }
                  />
                  I confirm these active players for this match
                </label>
              </fieldset>
            );
          })}
        </div>
        {lobbyCacheStatus && (
          <p className="mt-3 text-sm text-slate-300" role="status">
            {lobbyCacheStatus}
          </p>
        )}
      </details>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          choose([...e.dataTransfer.files]);
        }}
        className="rounded-lg border border-dashed border-slate-600 p-3"
      >
        <label className="block">
          Select or drop original screenshots
          <input
            className="block w-full"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            disabled={active}
            onChange={(e) => choose([...(e.target.files ?? [])])}
          />
        </label>
      </div>
      {files.length > 0 && (
        <div className="space-y-2">
          <label>
            Selected screenshot{" "}
            <select
              value={previewIndex}
              onChange={(e) => {
                setPreviewIndex(Number(e.target.value));
                setLens(null);
              }}
            >
              {files.map((f, i) => (
                <option key={i} value={i}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="secondary"
            disabled={active}
            onClick={() => choose(files.filter((_, i) => i !== previewIndex))}
          >
            Remove selected
          </button>
        </div>
      )}
      {(lens ? completedFiles[lens.index] : files[previewIndex]) && (
        <div className="space-y-2">
          <div className="max-h-80 overflow-auto rounded-lg bg-slate-950">
            {/* Browser-only preview of the selected original. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={
                lens
                  ? "Selected recognition evidence"
                  : "Original screenshot preview"
              }
              ref={previewImage}
              style={{
                width: zoom * 100 + "%",
                maxWidth: "none",
                ...(lens
                  ? {
                      objectPosition: "left top",
                      clipPath: `inset(${lens.box[1] * 100}% ${(1 - lens.box[0] - lens.box[2]) * 100}% ${(1 - lens.box[1] - lens.box[3]) * 100}% ${lens.box[0] * 100}%)`,
                    }
                  : {}),
              }}
            />
          </div>
          <label>
            Zoom{" "}
            <input
              type="range"
              min="1"
              max="4"
              step=".25"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
          <button
            className="secondary"
            type="button"
            onClick={() => fullscreen.current?.showModal()}
          >
            Fullscreen preview
          </button>
          {lens && (
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setLens(null);
                setZoom(1);
              }}
            >
              Show full image
            </button>
          )}
          <dialog
            ref={fullscreen}
            className="m-auto max-h-[95vh] w-[96vw] max-w-none bg-slate-950 p-3 text-white"
          >
            <button
              className="secondary"
              type="button"
              onClick={() => fullscreen.current?.close()}
            >
              Close preview
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Full original screenshot"
              className="max-h-[84vh] w-full object-contain"
              ref={fullImage}
            />
          </dialog>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="action"
          type="button"
          disabled={active || !files.length}
          onClick={() => void run()}
        >
          {captures.length ? "Run recognition again" : "Run recognition"}
        </button>
        {active && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              abort.current?.abort();
              setStage("Stopping after the current processing step…");
            }}
          >
            Cancel
          </button>
        )}
        <button
          className="secondary"
          type="button"
          disabled={active || captures.length === 0}
          onClick={() => {
            try {
              localStorage.setItem(
                key,
                JSON.stringify({
                  captures,
                  edits,
                  mode,
                  engine,
                  lineupSelections,
                  lineupConfirmed,
                  lobbyTemplates,
                  savedAt: new Date().toISOString(),
                }),
              );
              setStage("Draft saved on this browser.");
            } catch {
              setStage("Local storage is unavailable.");
            }
          }}
        >
          Save local draft
        </button>
        <button
          className="secondary"
          type="button"
          disabled={active}
          onClick={() => {
            try {
              const raw = localStorage.getItem(key);
              if (!raw) {
                setStage("No saved draft for this match.");
                return;
              }
              const saved = JSON.parse(raw);
              setCaptures(saved.captures);
              if (Array.isArray(saved.lobbyTemplates))
                setLobbyTemplates(
                  saved.lobbyTemplates.filter(
                    (value: ScreenRead) =>
                      value?.kind === "lobby" && Array.isArray(value.groups),
                  ),
                );
              setMode(saved.mode);
              setEdits(saved.edits);
              setEngine(saved.engine);
              setLineupSelections(
                restoreMatchLineups(
                  p.teams,
                  p.roster,
                  saved.lineupSelections,
                  p.matchLineup,
                ),
              );
              setLineupConfirmed(
                saved.lineupConfirmed && typeof saved.lineupConfirmed === "object"
                  ? saved.lineupConfirmed
                  : initialLineupConfirmation(p.teams, p.roster, p.matchLineup),
              );
              setCompletedFiles([]);
              setChosenCapture(0);
              setLens(null);
              setStage(
                "Local draft loaded. Original previews require the files to be reselected.",
              );
            } catch {
              setStage("Could not load the local draft.");
            }
          }}
        >
          Resume local draft
        </button>
      </div>
      <p role="status">
        {active && <progress className="mr-2 w-20" />}
        {stage}
      </p>
      {captures.length > 0 && (
        <>
          <p className="text-sm">
            {engine} · {captures.length} screenshot(s) · {duplicateCount}{" "}
            duplicate(s) skipped · {groups.length}{" "}
            {mode === "result" ? "placements" : "slots"} ·{" "}
            {
              groups
                .flatMap((g) => g.players)
                .filter((r) => r.name.candidates.length).length
            }{" "}
            name fields ·{" "}
            {mode === "result"
              ? groups.flatMap((g) => g.players).filter((r) => r.kills.value)
                  .length
              : 0}{" "}
            kill fields ·{" "}
            {proposed.teams.reduce((n, t) => n + t.players.length, 0)} proposed
            players · {proposed.teams.length} proposed teams · {scores.length}{" "}
            complete local drafts · {provisionalScores.length} provisional team
            scores · {unresolved} unresolved · {conflicts} conflicts
          </p>
          {mode === "result" && provisionalScores.length > 0 && (
            <section
              className="rounded-lg border border-amber-700/60 bg-amber-950/20 p-3"
              aria-label="Provisional team score drafts"
            >
              <h3 className="font-bold">Provisional team scores · unverified</h3>
              <p className="mt-1 text-sm text-amber-100/80">
                Calculated from complete, non-conflicting kill rows and consistent roster evidence. These drafts are not official and cannot be published from this panel.
              </p>
              <ul className="mt-2 divide-y divide-amber-900/60">
                {provisionalScores.map((result) => (
                  <li
                    key={result.placement}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
                  >
                    <strong className="mr-auto">
                      {result.teamName} · Place {result.placement}
                    </strong>
                    <span>{result.provisional!.kills} kills</span>
                    <span>{result.provisional!.total} points</span>
                    <span className="badge">
                      {result.provisional!.lineupEvidence.replaceAll("-", " ")}
                    </span>
                    {result.provisional!.playerAttribution === "pending" && (
                      <span className="text-amber-200">
                        Player attribution pending
                      </span>
                    )}
                    {!!result.warnings.length && (
                      <span className="text-amber-200">
                        Review: {result.warnings
                          .map((warning) => warning.replaceAll("-", " "))
                          .join("; ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {mode === "result" && (
            <p className="text-xs">
              {selected.reduce((n, c) => n + c.detectorRows, 0)} neural row
              regions · {selected.reduce((n, c) => n + c.numericReadings, 0)}{" "}
              CNN checks agreed. Model agreement is not verified accuracy.
            </p>
          )}
          {!canMerge && captures.length > 1 && (
            <label>
              Captures could not be merged safely. Review one at a time.
              <select
                value={chosenCapture}
                onChange={(e) => {
                  setChosenCapture(Number(e.target.value));
                  setEdits({});
                }}
              >
                {captures.map((c, i) => (
                  <option key={c.hash} value={i}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {groups.map((g) => {
            const row = reviewedEdits[g.number] ?? empty(g.number);
            const team = p.teams.find((t) => t.id === row.team);
            return (
              <details
                key={g.number}
                className="rounded-lg border border-slate-800 p-3"
              >
                <summary>
                  {mode === "result" ? "Placement " : "Slot "}
                  {g.number}{" "}
                  {automaticEdits[g.number] && !edits[g.number]
                    ? " · automatic draft"
                    : ""}{" "}
                  {provisionalGroups.find(
                    (result) => result.placement === g.number,
                  )?.scoreEligible
                    ? " · provisional score, unverified"
                    : ""}{" "}
                  {team?.name ??
                    proposed.teams.find((t) => t.placement === g.number)
                      ?.teamName ??
                    "· assignment unresolved"}
                </summary>
                {mode === "result" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <label>
                      Team{" "}
                      <select
                        value={row.team}
                        onChange={(e) =>
                          edit(g.number, (r) => ({
                            ...r,
                            team: e.target.value,
                            players: ["", "", "", ""],
                          }))
                        }
                      >
                        <option value="">Unresolved</option>
                        {p.teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Placement{" "}
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={row.rank || ""}
                        onChange={(e) =>
                          edit(g.number, (r) => ({
                            ...r,
                            rank: Number(e.target.value),
                          }))
                        }
                      />
                    </label>
                    {proposed.teams.some((t) => t.placement === g.number) && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => loadProposed(g.number)}
                      >
                        Fill available proposals
                      </button>
                    )}
                  </div>
                )}
                <ol className="mt-2 space-y-2">
                  {g.players.map((player, index) => {
                    const e =
                      player.name.value ??
                      player.name.candidates[0] ??
                      player.kills.value ??
                      player.kills.candidates[0];
                    const identitySuggestions =
                      mode === "result" && e && player.name.candidates.length
                        ? suggestPlayerIdentities(
                            player.name.candidates[0].text,
                            roster,
                            { teamId: row.team || undefined, limit: 3 },
                          )
                        : [];
                    const evidenceIndex =
                      e?.sourceIndex === undefined
                        ? -1
                        : captures.indexOf(selected[e.sourceIndex]);
                    return (
                      <li
                        key={index}
                        className="rounded border border-slate-800 p-2"
                      >
                        <p className="break-words">
                          OCR:{" "}
                          {player.name.candidates
                            .map((c) => c.text)
                            .join(" / ") || "Unresolved"}{" "}
                          {mode === "result" &&
                            " · kills " +
                              (player.kills.candidates
                                .map((c) => c.text)
                                .join(" / ") || "unresolved")}
                        </p>
                        {e && completedFiles[evidenceIndex] && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => {
                              setLens({ index: evidenceIndex, box: e.box });
                              setZoom(3);
                            }}
                          >
                            Show evidence crop
                          </button>
                        )}
                        {mode === "result" && (
                          <div className="grid items-end gap-2 sm:grid-cols-2">
                            <label>
                              Registered player{" "}
                              <select
                                value={row.players[index] ?? ""}
                                onChange={(ev) =>
                                  edit(g.number, (r) => ({
                                    ...r,
                                    players: r.players.map((v, i) =>
                                      i === index ? ev.target.value : v,
                                    ),
                                  }))
                                }
                              >
                                <option value="">Unresolved</option>
                                {roster
                                  .filter((p) => p.teamId === row.team)
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.ign}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label>
                              Individual kills{" "}
                              <input
                                type="number"
                                min="0"
                                max="99"
                                inputMode="numeric"
                                value={row.kills[index] ?? ""}
                                onChange={(ev) =>
                                  edit(g.number, (r) => ({
                                    ...r,
                                    kills: r.kills.map((v, i) =>
                                      i === index ? ev.target.value : v,
                                    ),
                                  }))
                                }
                              />
                            </label>
                          </div>
                        )}
                        {identitySuggestions.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-slate-400">
                              Suggestions to verify against screenshot:
                            </span>
                            {identitySuggestions.map((suggestion) => (
                              <button
                                key={suggestion.player.id}
                                type="button"
                                className="secondary"
                                aria-label={`Confirm ${suggestion.player.ign} for OCR ${player.name.candidates[0].text}`}
                                onClick={() =>
                                  edit(g.number, (r) => ({
                                    ...r,
                                    players: r.players.map((value, i) =>
                                      i === index
                                        ? suggestion.player.id
                                        : value,
                                    ),
                                  }))
                                }
                              >
                                {suggestion.player.ign} · {suggestion.evidence}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {mode === "result" && (
                  <label className="mt-2 block">
                    Review or correction reason{" "}
                    <input
                      value={row.reason}
                      maxLength={500}
                      onChange={(e) =>
                        edit(g.number, (r) => ({
                          ...r,
                          reason: e.target.value,
                        }))
                      }
                    />
                  </label>
                )}
              </details>
            );
          })}
          {mode === "result" && (
            <>
              <h3 className="font-bold">Recognized candidate · unverified</h3>
              <p className="text-sm text-slate-400">
                OCR, image-template and lineup matches are review candidates.
                They do not become verified standings by model agreement.
              </p>
              <h3 className="font-bold">
                Provisional scored teams · unverified{" "}
                {scores.length < p.teams.length && "· incomplete"}
              </h3>
              {!scores.length ? (
                <p>
                  Match points need a confirmed active lineup and a registered
                  identity plus a numeric kill value for every player selected
                  as active. Inactive rows are left blank, never assigned zero.
                </p>
              ) : (
                <ol className="list-decimal pl-5">
                  {scores.sort(compareBetaRows).map((r) => (
                    <li key={r.id}>
                      {r.name} · {r.total} total · {r.kills} kills ·{" "}
                      {r.placementPoints} placement points · {r.killPoints} kill
                      points · {r.booyahs} Booyah
                    </li>
                  ))}
                </ol>
              )}
              <p className="mt-2 text-xs text-amber-300">
                Verified results are created only in the audited match workflow
                after its required review and approval. Provisional points are
                never official standings.
              </p>
              {completedFiles.length === captures.length && canMerge && (
                <details>
                  <summary>
                    Transfer this review to the audited match editor
                  </summary>
                  <p className="text-sm">
                    This explicitly uploads the selected originals, recognized
                    evidence, match lineups and current corrections. The audited
                    editor still requires you to verify and approve or publish.
                  </p>
                  <button
                    className="secondary"
                    type="button"
                    disabled={active}
                    onClick={() =>
                      void p.onSharedSave(
                        completedFiles,
                        captures.map((c) => c.screen),
                        engine.includes("ONNX")
                          ? "v63-browser-v1"
                          : "browser-tesseract",
                        groups.flatMap((group) => {
                          const correction = reviewedEdits[group.number];
                          return correction &&
                            p.teams.some((team) => team.id === correction.team)
                            ? [
                                {
                                  teamId: correction.team,
                                  placement: correction.rank,
                                  note:
                                    correction.reason ||
                                    "Transferred from local review; verify against the screenshot.",
                                  players: correction.players.flatMap(
                                    (id, index) =>
                                      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                                        id,
                                      )
                                        ? [
                                            {
                                              id,
                                              kills: /^\d{1,2}$/.test(
                                                correction.kills[index] ?? "",
                                              )
                                                ? Number(
                                                    correction.kills[index],
                                                  )
                                                : null,
                                            },
                                          ]
                                        : [],
                                  ),
                                },
                              ]
                            : [];
                        }),
                        lineupSelections,
                      )
                    }
                  >
                    Transfer reviewed draft
                  </button>
                </details>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
