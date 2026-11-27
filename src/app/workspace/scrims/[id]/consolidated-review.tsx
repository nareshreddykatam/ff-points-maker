"use client";

import { useState } from "react";
import { saveRecognitionReviewDraft } from "../recognition-actions";
import { proposeScoreboard } from "@/lib/events/scoreboard-proposals";
import type { Candidate, Extraction, Region } from "@/lib/events/recognition";

type ReviewSource = {
  id: string;
  match: number;
  url: string;
  originals?: string[];
  extraction: Extraction;
  scans?: import("@/lib/events/layout-evidence").ScreenRead[];
};
type Player = {
  id: string;
  kills: number | null;
  crop?: Region;
  killCrop?: Region;
  nameSource?: number;
  killSource?: number;
  uncertain?: boolean;
};
type Row = {
  teamId: string;
  placement: number | null;
  players: Player[];
  note?: string;
};

export function ConsolidatedReview({
  sources,
  roster,
  teams,
}: {
  sources: ReviewSource[];
  roster: Candidate[];
  teams: { id: string; name: string }[];
}) {
  const [drafts, setDrafts] = useState<Record<string, Row[]>>(() =>
    Object.fromEntries(
      sources.map((source) => {
        const extracted = source.extraction.scoreboard
          ? proposeScoreboard(
              source.scans?.length
                ? source.scans
                : source.extraction.scoreboard,
              roster,
            )
          : undefined;
        const defaults = (extracted?.teams ?? []).map((team) => ({
          teamId: team.teamId,
          placement: team.placement,
          players: team.players.map((player) => ({
            id: player.player.id,
            kills: player.kills,
            crop: player.region,
            nameSource: player.nameSource,
            killSource: player.killSource,
            killCrop: player.killRegion,
            uncertain: player.uncertain,
          })),
        }));
        const previous = source.extraction.reviewDraft;
        const rows: Row[] = Array.isArray(previous)
          ? previous.flatMap((item) => {
              if (
                !item ||
                (item.teamId !== "" &&
                  !teams.some((team) => team.id === item.teamId)) ||
                !Array.isArray(item.players)
              )
                return [];
              const detected = defaults.find(
                (team) => team.teamId === item.teamId,
              );
              const players: Player[] = item.players
                .slice(0, 6)
                .map((player: Player) => ({
                  id: typeof player?.id === "string" ? player.id : "",
                  kills:
                    Number.isSafeInteger(player?.kills) &&
                    player.kills !== null &&
                    player.kills >= 0
                      ? player.kills
                      : null,
                  crop: detected?.players.find(
                    (entry) => entry.id === player?.id,
                  )?.crop,
                  killCrop: detected?.players.find(
                    (entry) => entry.id === player?.id,
                  )?.killCrop,
                  nameSource: detected?.players.find(
                    (entry) => entry.id === player?.id,
                  )?.nameSource,
                  killSource: detected?.players.find(
                    (entry) => entry.id === player?.id,
                  )?.killSource,
                  uncertain: true,
                }));
              return [
                {
                  teamId: item.teamId,
                  placement: Number.isSafeInteger(item.placement)
                    ? item.placement
                    : null,
                  players,
                  note: typeof item.note === "string" ? item.note : "",
                },
              ];
            })
          : defaults;
        return [source.id, rows];
      }),
    ),
  );
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState<string[]>([]);
  function amend(source: string, apply: (rows: Row[]) => Row[]) {
    setDrafts((previous) => ({
      ...previous,
      [source]: apply(previous[source] ?? []),
    }));
    setDirty((previous) =>
      previous.includes(source) ? previous : [...previous, source],
    );
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    setStatus("");
    try {
      const failed: string[] = [];
      for (const key of dirty) {
        const edits = (drafts[key] ?? []).map(
          ({ teamId, placement, note, players }) => ({
            teamId,
            placement,
            note,
            players: players.map(({ id, kills }) => ({ id, kills })),
          }),
        );
        const result = await saveRecognitionReviewDraft(key, edits);
        if (result.error) failed.push(key);
      }
      setDirty(failed);
      setStatus(
        failed.length
          ? "Some edits could not be saved. Retry those sources."
          : "Review drafts saved. Official results are unchanged.",
      );
    } catch {
      setStatus("Could not finish saving. Retry the pending sources.");
    } finally {
      setSaving(false);
    }
  }
  if (!sources.length) return null;
  return (
    <details className="panel space-y-3">
      <summary className="cursor-pointer font-bold">
        Review fields across matches
      </summary>
      <p className="text-sm">
        Save incomplete edits here. Publish only through the verified match
        review.
      </p>
      {sources.map((source) => {
        const rows = drafts[source.id] ?? [];
        const evidence = (index?: number) =>
          source.originals?.length ? source.originals[index ?? 0] : source.url;
        const editRow = (index: number, fn: (row: Row) => Row) =>
          amend(source.id, (previous) =>
            previous.map((row, i) => (i === index ? fn(row) : row)),
          );
        return (
          <details
            key={source.id}
            className="rounded border border-slate-700 p-2"
          >
            <summary className="cursor-pointer">
              Match {source.match} · {rows.length} team drafts
            </summary>
            <fieldset disabled={saving} className="space-y-3 pt-2">
              {(source.originals?.length
                ? source.originals
                : source.url
                  ? [source.url]
                  : []
              )
                .filter(Boolean)
                .map((url, index) => (
                  <a
                    className="secondary"
                    href={url}
                    key={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open original evidence {index + 1}
                  </a>
                ))}
              {rows.map((row, index) => (
                <section
                  key={index}
                  className="rounded border border-slate-700 p-2"
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label>
                      Team
                      <select
                        value={row.teamId}
                        onChange={(e) =>
                          editRow(index, (current) => ({
                            ...current,
                            teamId: e.target.value,
                            players: [],
                          }))
                        }
                      >
                        <option value="">Choose team</option>
                        {teams
                          .filter(
                            (team) =>
                              team.id === row.teamId ||
                              !rows.some((other) => other.teamId === team.id),
                          )
                          .map((team) => (
                            <option key={team.id} value={team.id}>
                              {team.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Placement
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={row.placement ?? ""}
                        onChange={(e) =>
                          editRow(index, (current) => ({
                            ...current,
                            placement: e.target.value
                              ? Number(e.target.value)
                              : null,
                          }))
                        }
                      />
                    </label>
                  </div>
                  {row.players.map((player, position) => (
                    <div key={position} className="grid gap-2 sm:grid-cols-3">
                      {evidence(player.nameSource) &&
                        player.crop &&
                        player.crop.x1 <= 1 &&
                        player.crop.y1 <= 1 &&
                        player.crop.x1 > player.crop.x0 &&
                        player.crop.y1 > player.crop.y0 && (
                          <Crop
                            source={evidence(player.nameSource)}
                            region={player.crop}
                          />
                        )}
                      <label>
                        Player {position + 1}
                        {player.uncertain ? " · check" : ""}
                        <select
                          value={player.id}
                          onChange={(e) =>
                            editRow(index, (current) => ({
                              ...current,
                              players: current.players.map((entry, i) =>
                                i === position
                                  ? {
                                      ...entry,
                                      id: e.target.value,
                                      uncertain: true,
                                    }
                                  : entry,
                              ),
                            }))
                          }
                        >
                          <option value="">Unresolved identity</option>
                          {roster
                            .filter(
                              (candidate) =>
                                candidate.teamId === row.teamId &&
                                (candidate.id === player.id ||
                                  !row.players.some(
                                    (entry) => entry.id === candidate.id,
                                  )),
                            )
                            .map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.ign}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        {evidence(player.killSource) && player.killCrop && (
                          <Crop
                            source={evidence(player.killSource)}
                            region={player.killCrop}
                            label="Elimination evidence crop"
                          />
                        )}
                        Eliminations
                        <input
                          type="number"
                          min={0}
                          value={player.kills ?? ""}
                          onChange={(e) =>
                            editRow(index, (current) => ({
                              ...current,
                              players: current.players.map((entry, i) =>
                                i === position
                                  ? {
                                      ...entry,
                                      kills: e.target.value
                                        ? Number(e.target.value)
                                        : null,
                                    }
                                  : entry,
                              ),
                            }))
                          }
                        />
                      </label>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    disabled={!row.teamId || row.players.length >= 6}
                    onClick={() =>
                      editRow(index, (current) => ({
                        ...current,
                        players: [...current.players, { id: "", kills: null }],
                      }))
                    }
                  >
                    Add player field
                  </button>
                  <label className="block">
                    Review notes
                    <textarea
                      value={row.note ?? ""}
                      maxLength={500}
                      onChange={(e) =>
                        editRow(index, (current) => ({
                          ...current,
                          note: e.target.value,
                        }))
                      }
                    />
                  </label>
                </section>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={
                  rows.length >= teams.length || rows.some((row) => !row.teamId)
                }
                onClick={() =>
                  amend(source.id, (previous) => [
                    ...previous,
                    { teamId: "", placement: null, players: [] },
                  ])
                }
              >
                Add team draft
              </button>
            </fieldset>
          </details>
        );
      })}
      <button
        type="button"
        className="action"
        disabled={!dirty.length || saving}
        onClick={() => void save()}
      >
        Save all edited review drafts
      </button>
      <p role="status">{status}</p>
    </details>
  );
}

function Crop({
  source,
  region,
  label = "OCR player name crop",
}: {
  source: string;
  region: Region;
  label?: string;
}) {
  if (
    region.x0 < 0 ||
    region.y0 < 0 ||
    region.x1 > 1 ||
    region.y1 > 1 ||
    region.x1 <= region.x0 ||
    region.y1 <= region.y0
  )
    return null;
  const w = region.x1 - region.x0,
    h = region.y1 - region.y0;
  return (
    <div
      className="relative self-end overflow-hidden rounded"
      style={{ aspectRatio: (16 * w) / (9 * h) }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private signed screenshot crop */}
      <img
        src={source}
        alt={label}
        className="absolute max-w-none"
        style={{
          width: 100 / w + "%",
          left: (-100 * region.x0) / w + "%",
          top: (-100 * region.y0) / h + "%",
        }}
      />
    </div>
  );
}
