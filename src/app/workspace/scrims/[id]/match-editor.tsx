"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Camera,
  Maximize,
  ChevronDown,
  Check,
  ImagePlus,
} from "lucide-react";
import {
  lineupForTeam,
  matchTeamOrder,
  matchSubmissionBlocker,
  matchesTeamSearch,
  type TeamEntry,
  type LineupRow,
  type MatchEntry,
  type PlayerSlot,
} from "@/lib/events/player-entry";
import {
  savePlayerResult,
  saveTeamTags,
  removeEndReference,
  stageScreenshot,
} from "../player-actions";

type PlayerDraft = { id?: string; name: string; kills: string };
type ScreenshotReference = {
  id: string;
  url: string;
  file?: File;
  object?: string;
};

export function MatchEditor({
  eventId,
  groupId,
  match,
  version,
  roster,
  points,
  multiplier,
  screenshot,
  savedReferences = [],
  savedTags = {},
  savedAbsences = [],
  object,
  lineup,
  defaults,
  strictApproval = false,
}: {
  eventId: string;
  groupId: string;
  match: number;
  version: number;
  roster: TeamEntry[];
  points: number[];
  multiplier: number;
  screenshot: string | null;
  savedReferences?: { object: string; url: string }[];
  savedTags?: Record<string, string[]>;
  savedAbsences?: string[];
  object: string | null;
  lineup: LineupRow[];
  defaults: LineupRow[];
  strictApproval?: boolean;
}) {
  const router = useRouter();
  const [rev, setRev] = useState(version);
  const [results, setResults] = useState<MatchEntry[]>(() =>
    roster
      .filter((r) => r.placement !== null && r.kills !== null && r.selected)
      .map((r) => ({
        team_id: r.id,
        placement: r.placement!,
        kills: r.kills,
        players: lineup.some((p) => p.team_id === r.id)
          ? lineup
              .filter((p) => p.team_id === r.id)
              .map((p) => ({
                slot: p.slot,
                id: p.player_id,
                name: p.player_name,
                kills: p.kills ?? 0,
              }))
          : null,
      })),
  );
  const [participants, setParticipants] = useState(() =>
    roster
      .filter(
        (t) =>
          (t.slot != null || t.placement != null) &&
          !savedAbsences.includes(t.id),
      )
      .map((t) => t.id),
  );
  const [teamTags, setTeamTags] = useState(savedTags);
  const [tagInput, setTagInput] = useState("");
  const [savingTags, setSavingTags] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [team, setTeam] = useState<TeamEntry | null>(null);
  const [players, setPlayers] = useState<PlayerDraft[]>([]);
  const [entryMode, setEntryMode] = useState<"team" | "player">("player");
  const [teamKills, setTeamKills] = useState("");
  const [placement, setPlacement] = useState(0);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [message, setMessage] = useState("");
  const [verificationReason, setVerificationReason] = useState("");
  const [review, setReview] = useState(false);
  const [references, setReferences] = useState<ScreenshotReference[]>(() =>
    savedReferences.length
      ? savedReferences.map((item) => ({ ...item, id: item.object }))
      : screenshot
        ? [{ id: "saved", url: screenshot, object: object ?? undefined }]
        : [],
  );
  const [selectedReference, setSelectedReference] = useState<string | null>(
    savedReferences[0]?.object ?? (screenshot ? "saved" : null),
  );
  const image =
    references.find((item) => item.id === selectedReference)?.url ?? null;
  const path =
    references.find((item) => item.id === selectedReference)?.object ?? null;
  const [uploading, setUploading] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [zoom, setZoom] = useState(100);
  const localUrls = useRef(new Set<string>());
  const viewer = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ distance: number; zoom: number } | null>(null);
  useEffect(
    () => () => {
      for (const url of localUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const sorted = matchTeamOrder(roster);
  const completed = results.filter((row) =>
    participants.includes(row.team_id),
  ).length;
  const absentTeams = roster
    .filter((t) => t.slot != null && !participants.includes(t.id))
    .map((t) => t.id);
  const all = participants.length > 0 && completed === participants.length;
  const submissionBlocker = matchSubmissionBlocker({
    complete: all,
    uploading,
    reason: strictApproval ? verificationReason : "Manual match saved",
    requiresEvidence: strictApproval,
    hasScreenshot: Boolean(path),
    hasPlayerBreakdowns: results
      .filter((row) => participants.includes(row.team_id))
      .every((row) => !!row.players?.length),
  });
  const taken = results
    .filter((r) => r.team_id !== team?.id)
    .map((r) => r.placement);
  const playerKillsValid = players.every(
    (row) => row.kills === "" || /^(0|[1-9][0-9]*)$/.test(row.kills),
  );
  const kills = players.reduce(
    (sum, row) =>
      sum + (/^(0|[1-9][0-9]*)$/.test(row.kills) ? Number(row.kills) : 0),
    0,
  );
  const placementPoints = points[placement - 1] ?? 0;
  const prior = results.find((row) => row.team_id === team?.id);
  const legacy = prior?.players === null && prior.kills !== null;
  const matchingPlayerNames = (id: string) => {
    const term = query.trim().toLowerCase();
    return term
      ? [
          ...new Set(
            defaults
              .filter(
                (player) =>
                  player.team_id === id &&
                  player.player_name.toLowerCase().includes(term),
              )
              .map((player) => player.player_name),
          ),
        ]
      : [];
  };
  const matchingTags = (id: string) =>
    query.trim()
      ? (teamTags[id] ?? []).filter((tag) =>
          tag.toLowerCase().includes(query.trim().toLowerCase()),
        )
      : [];
  const visibleTeams = sorted.filter(
    (t) =>
      participants.includes(t.id) &&
      (matchesTeamSearch(t, query) ||
        matchingPlayerNames(t.id).length > 0 ||
        matchingTags(t.id).length > 0),
  );

  function select(item: TeamEntry) {
    const saved = results.find((r) => r.team_id === item.id);
    const defaultsForTeam = lineupForTeam(item.id, [], defaults);
    const hasRoster = defaultsForTeam.some((p) => p.name.trim());
    setTeam(item);
    setTagInput((teamTags[item.id] ?? []).join(", "));
    setPlacement(saved?.placement ?? 0);
    setQuery("");
    setSearching(false);
    setMessage("");
    setEntryMode(
      saved?.players === null
        ? "team"
        : hasRoster || !!saved?.players?.length
          ? "player"
          : "team",
    );
    setTeamKills(
      saved?.players === null && saved.kills !== null
        ? String(saved.kills)
        : "",
    );
    const savedSlots = saved?.players
      ? Array.from({ length: 6 }, (_, i) =>
          saved.players?.find((p) => p.slot === i + 1),
        )
      : null;
    setPlayers(
      savedSlots
        ? savedSlots.map((p) => ({
            id: p?.id,
            name: p?.name ?? "",
            kills: p ? String(p.kills) : "",
          }))
        : defaultsForTeam.map((p) => ({
            id: p.id,
            name: p.name,
            kills: "",
          })),
    );
  }

  function addReferences(files: File[]) {
    if (!files.length) return;
    const valid = files.filter(
      (file) =>
        ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
        file.size > 0 &&
        file.size <= 10485760,
    );
    if (valid.length !== files.length) {
      setMessage("Only PNG, JPEG or WebP images up to 10 MB can be added.");
    }
    const remaining = Math.max(0, 6 - references.length);
    const added = valid.slice(0, remaining).map((file) => {
      const url = URL.createObjectURL(file);
      localUrls.current.add(url);
      return { id: crypto.randomUUID(), url, file };
    });
    if (valid.length > remaining) {
      setMessage(
        "This review supports up to six screenshot references at a time.",
      );
    } else if (added.length) {
      setMessage(
        "References added locally. Select one and attach it to save as match evidence.",
      );
    }
    if (added.length) {
      setReferences((current) => [...current, ...added]);
      setSelectedReference(added[0].id);
      setExpanded(true);
      setZoom(100);
    }
  }

  async function attachSelectedReference() {
    if (!selectedReference || uploading) return;
    const selected = references.find((item) => item.id === selectedReference);
    if (!selected?.file) {
      setMessage(
        "This screenshot is already attached as the saved match evidence.",
      );
      return;
    }
    setMessage("");
    setUploading(true);
    const data = new FormData();
    data.set("screenshot", selected.file);
    try {
      const response = await stageScreenshot(eventId, groupId, match, data);
      if (response.error) {
        setMessage(response.error);
      } else {
        setReferences((current) =>
          current.map((item) =>
            item.id === selected.id
              ? {
                  ...item,
                  url: response.url || item.url,
                  object: response.object,
                  file: undefined,
                }
              : item,
          ),
        );
        if (response.url && localUrls.current.has(selected.url)) {
          URL.revokeObjectURL(selected.url);
          localUrls.current.delete(selected.url);
        }
        setMessage(
          response.error ?? "Selected screenshot attached to this match.",
        );
      }
    } catch {
      setMessage("Upload failed. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function replaceSelectedReference(file: File) {
    const selected = references.find((item) => item.id === selectedReference);
    if (!selected || uploading) return;
    setUploading(true);
    setMessage("");
    try {
      const data = new FormData();
      data.set("screenshot", file);
      const uploaded = await stageScreenshot(eventId, groupId, match, data);
      if (uploaded.error || !uploaded.object) {
        setMessage(uploaded.error ?? "Could not upload replacement End SS.");
        return;
      }
      const response = selected.object
        ? await removeEndReference(groupId, match, selected.object)
        : null;
      const url = uploaded.url ?? URL.createObjectURL(file);
      if (!uploaded.url) localUrls.current.add(url);
      const next = { id: uploaded.object, object: uploaded.object, url };
      if (response?.error) {
        setReferences((current) => [...current, next]);
        setMessage(
          "New End SS uploaded. The previous reference is still attached.",
        );
      } else {
        if (localUrls.current.delete(selected.url))
          URL.revokeObjectURL(selected.url);
        setReferences((current) =>
          current.map((item) => (item.id === selected.id ? next : item)),
        );
        setMessage("End SS replaced.");
      }
      selectReference(next.id);
    } catch {
      setMessage(
        "Could not confirm the replacement. Refresh to check the saved End SS list.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function removeSelectedReference() {
    const selected = references.find((item) => item.id === selectedReference);
    if (!selected || uploading) return;
    setUploading(true);
    try {
      if (selected.object) {
        const response = await removeEndReference(
          groupId,
          match,
          selected.object,
        );
        if (response.error) {
          setMessage(response.error);
          return;
        }
      }
      if (localUrls.current.delete(selected.url))
        URL.revokeObjectURL(selected.url);
      const remaining = references.filter((item) => item.id !== selected.id);
      setReferences(remaining);
      setSelectedReference(remaining[0]?.id ?? null);
      setZoom(100);
      setMessage("End SS removed from this match’s reference list.");
    } catch {
      setMessage("Could not remove End SS. Check your connection and retry.");
    } finally {
      setUploading(false);
    }
  }

  function selectReference(id: string) {
    setSelectedReference(id);
    setZoom(100);
    setExpanded(true);
  }

  async function save(next = false, final = false) {
    if (saving.current || uploading) return;
    if (final && submissionBlocker) {
      setMessage(submissionBlocker);
      return;
    }
    let rows = results;
    if (!final && team) {
      if (!placement || taken.includes(placement)) {
        setMessage("Choose an unused placement.");
        return;
      }
      let teamTotal: number;
      let entries: (PlayerSlot & { slot: number })[] | null;
      if (entryMode === "team") {
        if (
          !/^(0|[1-9][0-9]*)$/.test(teamKills) ||
          !Number.isSafeInteger(Number(teamKills))
        ) {
          setMessage(
            "Enter a whole team kill total. Leave no value guessed or blank.",
          );
          return;
        }
        teamTotal = Number(teamKills);
        entries = null;
      } else {
        if (
          !playerKillsValid ||
          players.some((p) => p.kills === "" && p.name.trim()) ||
          players.some(
            (p) =>
              (p.kills !== "" && !Number.isSafeInteger(Number(p.kills))) ||
              (Number(p.kills || 0) > 0 && !p.name.trim()),
          )
        ) {
          setMessage(
            "Enter a whole kill value for each named player, and a name for every nonzero value.",
          );
          return;
        }
        entries = players
          .map((p, i) => ({
            id: p.id,
            name: p.name.trim(),
            kills: p.kills === "" ? 0 : Number(p.kills),
            slot: i + 1,
          }))
          .filter((p) => p.name);
        if (!entries.length) {
          setMessage("Add player evidence or switch to team total entry.");
          return;
        }
        teamTotal = entries.reduce((sum, p) => sum + p.kills, 0);
      }
      rows = [
        ...results.filter((r) => r.team_id !== team.id),
        {
          team_id: team.id,
          placement,
          kills: teamTotal,
          players: entries,
        },
      ];
    }
    rows = rows.filter((r) => participants.includes(r.team_id));
    if (final && rows.length !== participants.length) {
      setMessage("Save each participating team before submitting.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await savePlayerResult(
        groupId,
        match,
        rev,
        final,
        rows,
        path,
        final && strictApproval ? verificationReason : undefined,
        absentTeams,
      );
      if (response.error) {
        setMessage(response.error);
        return;
      }
      setRev(response.version!);
      setResults(
        rows.map((row) => ({
          ...row,
          players:
            row.players?.map((player) => ({
              ...player,
              id:
                response.identities?.find(
                  (saved) =>
                    saved.team_id === row.team_id && saved.slot === player.slot,
                )?.player_id ?? player.id,
            })) ?? null,
        })),
      );
      setMessage(final ? "Result submitted." : "Team result saved.");
      if (final) {
        setTeam(null);
        setReview(false);
        router.refresh();
      } else if (next) {
        const item = sorted.find(
          (t) =>
            participants.includes(t.id) &&
            !rows.some((r) => r.team_id === t.id),
        );
        if (item) select(item);
        else {
          setTeam(null);
          setReview(strictApproval);
        }
      } else {
        setTeam(null);
        setSearching(true);
      }
    } catch {
      setMessage(
        "Could not confirm this save. Check your connection and retry. If the match changed, reload to see the latest saved revision.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function imageView(full = false) {
    return (
      <div
        className={
          "overflow-auto rounded-lg bg-[#080b15] " +
          (full ? "max-h-[72dvh]" : "max-h-[55dvh]")
        }
        style={{ touchAction: "pan-x pan-y" }}
        onTouchStart={(e) => {
          if (e.touches.length === 2)
            touchStart.current = {
              distance: Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY,
              ),
              zoom,
            };
        }}
        onTouchMove={(e) => {
          if (
            e.touches.length === 2 &&
            touchStart.current &&
            touchStart.current.distance > 0
          ) {
            const delta = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY,
            );
            setZoom(
              Math.max(
                100,
                Math.min(
                  300,
                  (touchStart.current.zoom * delta) /
                    touchStart.current.distance,
                ),
              ),
            );
          }
        }}
        onTouchEnd={() => {
          touchStart.current = null;
        }}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt="Uploaded match-end results"
            className="mx-auto block h-auto max-w-none object-contain"
            style={{
              width: zoom + "%",
              maxHeight: zoom === 100 ? "55dvh" : undefined,
            }}
            onError={() =>
              setMessage(
                "The saved image could not be displayed. Refresh to renew its preview link.",
              )
            }
          />
        ) : (
          <div className="grid min-h-32 place-content-center gap-2 text-center text-slate-400">
            <Camera className="mx-auto" size={25} />
            <span>Select a screenshot to preview it here.</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="panel space-y-3 xl:sticky xl:top-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">End SS</h2>
          <button
            type="button"
            className="icon-action"
            aria-label={expanded ? "Collapse screenshot" : "Expand screenshot"}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronDown size={20} className={expanded ? "rotate-180" : ""} />
          </button>
        </div>
        {expanded && imageView()}
        {references.length > 0 && (
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Screenshot references"
          >
            {references.map((reference, index) => (
              <button
                key={reference.id}
                type="button"
                className={
                  selectedReference === reference.id ? "action" : "secondary"
                }
                aria-pressed={selectedReference === reference.id}
                onClick={() => selectReference(reference.id)}
              >
                Screenshot {index + 1}
                {reference.file ? " · local" : " · attached"}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="secondary cursor-pointer">
            <ImagePlus size={17} /> Add End SS
            <input
              className="sr-only"
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                addReferences([...(e.target.files ?? [])]);
                e.currentTarget.value = "";
              }}
            />
          </label>
          {references.some(
            (reference) => reference.id === selectedReference && reference.file,
          ) && (
            <button
              type="button"
              className="secondary"
              disabled={uploading}
              onClick={() => void attachSelectedReference()}
            >
              Attach selected screenshot
            </button>
          )}
          {selectedReference && (
            <label className="secondary cursor-pointer">
              Replace selected End SS
              <input
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void replaceSelectedReference(file);
                }}
              />
            </label>
          )}
          {selectedReference && (
            <button
              type="button"
              className="secondary"
              disabled={uploading}
              onClick={() => void removeSelectedReference()}
            >
              Remove selected End SS
            </button>
          )}
          {image && (
            <button
              type="button"
              className="secondary"
              onClick={() => viewer.current?.showModal()}
            >
              <Maximize size={17} /> Fullscreen
            </button>
          )}
        </div>
        {uploading && (
          <div role="status">
            <progress className="w-full" />
            Uploading screenshot…
          </div>
        )}
        <dialog
          ref={viewer}
          className="fixed inset-0 h-dvh max-h-dvh w-screen max-w-none border-0 bg-[#11192a] p-4 text-slate-50 backdrop:bg-black/80"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <label>
              Zoom
              <input
                type="range"
                min={100}
                max={300}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => viewer.current?.close()}
            >
              Close preview
            </button>
          </div>
          {imageView(true)}
        </dialog>
      </section>
      <section className="panel min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Result entry</h2>
          <span className="badge">
            {completed} of {participants.length} teams completed
          </span>
        </div>
        <progress
          className="h-2 w-full accent-indigo-400"
          value={completed}
          max={Math.max(1, participants.length)}
        />
        {message && (
          <p
            role="status"
            className="rounded-lg border border-slate-700 px-3 py-2 text-sm"
          >
            {message}
          </p>
        )}
        {review ? (
          <div className="space-y-3">
            <h3 className="font-bold">Review match results</h3>
            <ul className="divide-y divide-slate-800">
              {results
                .filter((r) => participants.includes(r.team_id))
                .sort((a, b) => a.placement - b.placement)
                .map((row) => (
                  <li
                    key={row.team_id}
                    className="flex justify-between gap-2 py-2"
                  >
                    <span>
                      {row.placement}.{" "}
                      {roster.find((t) => t.id === row.team_id)?.name}
                    </span>
                    <span>{row.kills} kills</span>
                  </li>
                ))}
            </ul>
            {strictApproval && (
              <label>
                Verification reason (8–500 characters)
                <textarea
                  value={verificationReason}
                  maxLength={500}
                  aria-describedby="match-submission-requirements"
                  onChange={(event) =>
                    setVerificationReason(event.target.value)
                  }
                />
              </label>
            )}
            <p
              id="match-submission-requirements"
              className="text-sm text-slate-300"
              role="status"
            >
              {submissionBlocker}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="secondary"
                onClick={() => setReview(false)}
              >
                Back to teams
              </button>
              <button
                type="button"
                className="action"
                disabled={busy || Boolean(submissionBlocker)}
                onClick={() => void save(false, true)}
              >
                {busy ? "Submitting…" : "Submit match result"}
              </button>
            </div>
          </div>
        ) : team ? (
          <div className="space-y-4">
            <details>
              <summary className="cursor-pointer">Player tags</summary>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1">
                  Tags (comma separated)
                  <input
                    value={tagInput}
                    onChange={(event) => setTagInput(event.target.value)}
                    maxLength={600}
                  />
                </label>
                <button
                  type="button"
                  className="secondary min-h-11"
                  disabled={savingTags}
                  onClick={async () => {
                    setSavingTags(true);
                    try {
                      const saved = await saveTeamTags(
                        eventId,
                        team.id,
                        tagInput,
                      );
                      if (saved.error) setMessage(saved.error);
                      else {
                        setTeamTags((previous) => ({
                          ...previous,
                          [team.id]: saved.tags ?? [],
                        }));
                        setMessage("Player tags saved.");
                      }
                    } catch {
                      setMessage(
                        "Could not save player tags. Check your connection and retry.",
                      );
                    } finally {
                      setSavingTags(false);
                    }
                  }}
                >
                  {savingTags ? "Saving…" : "Save tags"}
                </button>
              </div>
            </details>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TeamLogo url={team.logo} />
                <h3 className="text-lg font-bold">
                  {team.slot == null ? "Unassigned" : "Slot " + team.slot} ·{" "}
                  {team.name}
                </h3>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setTeam(null);
                  setSearching(true);
                }}
              >
                Cancel
              </button>
            </div>
            <label>
              Placement
              <select
                aria-label="Placement"
                value={placement}
                onChange={(e) => setPlacement(Number(e.target.value))}
              >
                <option value={0}>Select placement</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option
                    key={i}
                    value={i + 1}
                    disabled={taken.includes(i + 1)}
                  >
                    {i + 1}
                    {taken.includes(i + 1) ? " · Taken" : ""}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Kill entry mode"
            >
              <button
                type="button"
                className={entryMode === "team" ? "action" : "secondary"}
                aria-pressed={entryMode === "team"}
                onClick={() => setEntryMode("team")}
              >
                Team total
              </button>
              <button
                type="button"
                className={entryMode === "player" ? "action" : "secondary"}
                aria-pressed={entryMode === "player"}
                onClick={() => setEntryMode("player")}
              >
                Player-wise
              </button>
            </div>
            {entryMode === "player" ? (
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-bold">
                  Active player lineup
                </legend>
                {players.map((p, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] items-end gap-2"
                  >
                    <label>
                      Player {i + 1}
                      <input
                        placeholder="Optional name"
                        maxLength={80}
                        value={p.name}
                        onChange={(e) =>
                          setPlayers((rows) =>
                            rows.map((v, j) =>
                              j === i ? { ...v, name: e.target.value } : v,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Kills
                      <input
                        aria-label={`Player ${i + 1} kills`}
                        type="text"
                        inputMode="numeric"
                        value={p.kills}
                        onChange={(e) =>
                          setPlayers((rows) =>
                            rows.map((v, j) =>
                              j === i ? { ...v, kills: e.target.value } : v,
                            ),
                          )
                        }
                      />
                    </label>
                    {p.id ? (
                      <button
                        type="button"
                        className="secondary px-2 text-xs"
                        onClick={() =>
                          setPlayers((rows) =>
                            rows.map((v, j) =>
                              j === i ? { name: "", kills: "" } : v,
                            ),
                          )
                        }
                      >
                        Substitute
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </fieldset>
            ) : (
              <label>
                Team kills
                <input
                  aria-label="Team kills"
                  type="text"
                  inputMode="numeric"
                  value={teamKills}
                  onChange={(e) => setTeamKills(e.target.value)}
                />
                <span className="text-sm text-slate-400">
                  Enter the observed total. Blank values remain missing.
                </span>
              </label>
            )}
            {legacy && (
              <p className="text-sm text-slate-300">
                This result was recorded before player statistics. Its team
                total is retained as a team-total entry unless you switch modes.
              </p>
            )}
            <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950/70 p-3 text-sm sm:grid-cols-4">
              {[
                [
                  "Team kills",
                  entryMode === "team"
                    ? teamKills === ""
                      ? "—"
                      : teamKills
                    : kills,
                ],
                ["Placement points", placementPoints],
                [
                  "Kill points",
                  Number(
                    (
                      (entryMode === "team" ? Number(teamKills || 0) : kills) *
                      multiplier
                    ).toFixed(3),
                  ),
                ],
                [
                  "Total",
                  Number(
                    (
                      placementPoints +
                      (entryMode === "team" ? Number(teamKills || 0) : kills) *
                        multiplier
                    ).toFixed(3),
                  ),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            {placement === 1 && <p className="badge">Booyah</p>}
            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap gap-2 rounded-lg bg-[#141b2d] p-2 lg:static">
              {image && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => viewer.current?.showModal()}
                >
                  <Camera size={16} /> View screenshot
                </button>
              )}
              <button
                type="button"
                className="action"
                disabled={busy || uploading}
                onClick={() => void save()}
              >
                {prior ? "Save edited result" : "Save team result"}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy || uploading}
                onClick={() => void save(true)}
              >
                Save and enter next team
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setPlacement(0);
                  setPlayers(
                    Array.from({ length: 6 }, () => ({ name: "", kills: "" })),
                  );
                  setTeamKills("");
                  setEntryMode("player");
                }}
              >
                Clear unsaved form
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="relative">
              <span className="sr-only">Search team, tag or slot</span>
              <Search
                size={18}
                className="absolute top-3 left-3 text-slate-400"
              />
              <input
                className="w-full pl-10!"
                placeholder="Search team, tag or slot..."
                value={query}
                onFocus={() => setSearching(true)}
                onChange={(e) => {
                  setSearching(true);
                  setQuery(e.target.value);
                }}
              />
            </label>
            {searching && (
              <ul className="max-h-72 divide-y divide-slate-800 overflow-auto rounded-lg border border-slate-800">
                {visibleTeams.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left hover:bg-slate-800"
                      onClick={() => select(item)}
                    >
                      <span>
                        {item.slot == null ? "Unassigned" : "Slot " + item.slot}{" "}
                        · {item.name}
                        {matchingTags(item.id).length > 0 && (
                          <small className="block text-orange-300">
                            {matchingTags(item.id).join(", ")}
                          </small>
                        )}
                        {matchingPlayerNames(item.id).length > 0 && (
                          <small className="block text-orange-300">
                            {matchingPlayerNames(item.id).join(", ")}
                          </small>
                        )}
                      </span>
                      {results.some((row) => row.team_id === item.id) ? (
                        <span className="flex gap-1 text-xs text-emerald-300">
                          <Check size={14} />
                          Saved
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Incomplete
                        </span>
                      )}
                    </button>
                  </li>
                ))}
                {!visibleTeams.length && (
                  <li className="p-3 text-sm text-slate-400">
                    No matching teams.
                  </li>
                )}
              </ul>
            )}
            <details className="rounded-lg border border-slate-800 p-3">
              <summary className="cursor-pointer text-sm font-semibold">
                Match participation
              </summary>
              <div className="mt-3 grid gap-3">
                {sorted.map((item) => (
                  <label key={item.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={participants.includes(item.id)}
                      disabled={
                        item.slot == null ||
                        results.some((row) => row.team_id === item.id)
                      }
                      onChange={(e) =>
                        setParticipants((previous) =>
                          e.target.checked
                            ? [...previous, item.id]
                            : previous.filter((id) => id !== item.id),
                        )
                      }
                    />
                    <span>
                      {item.slot == null ? "Unassigned" : "Slot " + item.slot} ·{" "}
                      {item.name}
                    </span>
                    <span className="ml-auto text-xs text-slate-400">
                      {results.some((row) => row.team_id === item.id)
                        ? "Played"
                        : item.slot == null
                          ? "Unassigned"
                          : participants.includes(item.id)
                            ? "Pending"
                            : "Absent"}
                    </span>
                  </label>
                ))}
              </div>
            </details>
            <p className="text-sm text-slate-300">
              {roster.length} registered · {completed} played ·{" "}
              {absentTeams.length} absent · {participants.length - completed}{" "}
              pending
            </p>
            {!all && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || uploading || !completed}
                  onClick={() => void save()}
                >
                  Save incomplete match
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !completed}
                  onClick={() =>
                    setParticipants(
                      roster
                        .filter((item) =>
                          results.some((row) => row.team_id === item.id),
                        )
                        .map((item) => item.id),
                    )
                  }
                >
                  Mark remaining teams absent
                </button>
              </div>
            )}
            <button
              type="button"
              className="action"
              disabled={!all || busy || uploading}
              onClick={() =>
                strictApproval ? setReview(true) : void save(false, true)
              }
            >
              {busy ? "Saving…" : "Save Match"}
            </button>
          </>
        )}
      </section>
    </div>
  );
}

function TeamLogo({ url }: { url?: string }) {
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="size-7 rounded object-contain" />;
}
