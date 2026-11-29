"use client";

import { proposeScoreboard } from "@/lib/events/scoreboard-proposals";
import { LayoutReview } from "./layout-review";
import { AiRecognitionBeta } from "./ai-recognition-beta";
import Link from "next/link";
import { useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Camera, UploadCloud } from "lucide-react";
import { extractScreenshot } from "@/lib/events/ocr-browser";
import {
  recognizeRoster,
  type Candidate,
  type Extraction,
  type Proposal,
} from "@/lib/events/recognition";
import type { OCRJob } from "@/lib/events/recognition-data";
import type { MatchEntry } from "@/lib/events/player-entry";
import type { SavedMatchPlayer } from "@/lib/events/match-lineup";
import {
  approveRecognized,
  recordRecognition,
  saveRecognitionReviewDraft,
  uploadRecognition,
} from "../recognition-actions";
import { addRosterToGroup, linkRoster } from "../../rosters/actions";

type Props = {
  event: string;
  group: string;
  match: number;
  matchCount?: number;
  lobbyManagedSeparately?: boolean;
  strictApproval?: boolean;
  version: number;
  points: number[];
  multiplier: number;
  roster: Candidate[];
  jobs: OCRJob[];
  directory: { id: string; name: string }[];
  eventTeams: { id: string; name: string; registered_team_id: string | null }[];
  previous: MatchEntry[];
  matchLineup?: SavedMatchPlayer[];
  tournament?: boolean;
};
type Review = Proposal & {
  job: string;
  confirmed: boolean;
  verificationNote?: string;
};
function reviewExtraction(extraction: Extraction, roster: Candidate[]) {
  return extraction.scoreboard?.kind === "result"
    ? proposeScoreboard(extraction.scoreboard, roster)
    : recognizeRoster(extraction, roster);
}
function jobReview(job: OCRJob, jobs: OCRJob[], roster: Candidate[]) {
  const batch = job.extraction?.scoreboardBatch;
  if (!batch)
    return job.extraction
      ? reviewExtraction(job.extraction, roster)
      : undefined;
  const group = jobs.filter(
    (item) =>
      item.extraction?.scoreboardBatch === batch && item.extraction?.scoreboard,
  );
  if (group[0]?.id !== job.id) return undefined;
  return proposeScoreboard(
    group.flatMap((item) => item.extraction?.scoreboard ?? []),
    roster,
  );
}
function restoreReviews(job: OCRJob, p: Props): Review[] {
  const saved = job.extraction?.reviewDraft;
  if (!Array.isArray(saved))
    return (jobReview(job, p.jobs, p.roster)?.teams ?? []).map((team) => ({
      ...team,
      job: job.id,
      confirmed: false,
    }));
  return saved.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const team = p.eventTeams.find((team) => team.id === row.teamId);
    if (!team) return [];
    const automated = jobReview(job, p.jobs, p.roster)?.teams.find(
      (item) => item.teamId === team.id,
    );
    const players = (Array.isArray(row.players) ? row.players : [])
      .slice(0, 6)
      .flatMap((raw: unknown) => {
        if (!raw || typeof raw !== "object") return [];
        const entry = raw as { id?: unknown; kills?: unknown };
        const player = p.roster.find(
          (item) => item.id === entry.id && item.teamId === team.id,
        );
        if (!player) return [];
        const found = automated?.players.find(
          (item) => item.player.id === player.id,
        );
        return [
          {
            player,
            kills:
              typeof entry.kills === "number" &&
              Number.isSafeInteger(entry.kills) &&
              entry.kills >= 0
                ? entry.kills
                : null,
            raw: found?.raw ?? "",
            confidence: found?.confidence ?? 0,
            region: found?.region ?? emptyRegion,
            uncertain: true,
          },
        ];
      });
    return [
      {
        job: job.id,
        teamId: team.id,
        teamName: team.name,
        players,
        placement:
          Number.isInteger(row.placement) &&
          row.placement >= 1 &&
          row.placement <= 12
            ? row.placement
            : null,
        confidence: automated?.confidence ?? 0,
        issues: automated?.issues ?? [],
        confirmed: false,
        verificationNote:
          typeof row.note === "string" ? row.note.slice(0, 500) : undefined,
      },
    ];
  });
}
const emptyRegion = { x0: 0, x1: 0, y0: 0, y1: 0 };

export function RecognitionWorkspace(p: Props) {
  const router = useRouter();
  const [jobs, setJobs] = useState(p.jobs);
  const extracted = useMemo(
    () =>
      new Map(
        jobs.flatMap((job) => {
          const result = jobReview(job, jobs, p.roster);
          return result ? [[job.id, result] as const] : [];
        }),
      ),
    [jobs, p.roster],
  );
  const [reviews, setReviews] = useState<Review[]>(() =>
    p.jobs.flatMap((job) => restoreReviews(job, p)),
  );
  const [status, setStatus] = useState("");
  const [scoreboardMode, setScoreboardMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(p.version);
  const [saved, setSaved] = useState(p.previous);
  const [eventTeam, setEventTeam] = useState("");
  const [registered, setRegistered] = useState("");
  const [manualTeam, setManualTeam] = useState<Record<string, string>>({});
  const running = useRef(false);
  const finish = () => {
    running.current = false;
    setBusy(false);
  };
  const start = () => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    return true;
  };
  const counts = new Map<string, number>();
  reviews.forEach((review) =>
    counts.set(review.teamId, (counts.get(review.teamId) ?? 0) + 1),
  );
  async function saveWork(job: string) {
    if (!start()) return;
    const edits = reviews
      .filter((item) => item.job === job)
      .map((item) => ({
        teamId: item.teamId,
        placement: item.placement,
        note: item.verificationNote,
        players: item.players.map((player) => ({
          id: player.player.id,
          kills: player.kills,
        })),
      }));
    try {
      const result = await saveRecognitionReviewDraft(job, edits);
      if (!result.error)
        setJobs((items) =>
          items.map((item) =>
            item.id === job && item.extraction
              ? {
                  ...item,
                  extraction: { ...item.extraction, reviewDraft: edits },
                }
              : item,
          ),
        );
      setStatus(
        result.error ??
          "Review draft saved. Incomplete fields remain unpublished.",
      );
    } catch {
      setStatus("Could not save this review draft.");
    } finally {
      finish();
    }
  }
  function amend(job: string, team: string, fn: (item: Review) => Review) {
    setReviews((list) =>
      list.map((item) =>
        item.job === job && item.teamId === team ? fn(item) : item,
      ),
    );
  }
  async function processImage(job: OCRJob, image: Blob, batch?: string) {
    let extraction: Extraction;
    try {
      if (batch || scoreboardMode || job.extraction?.scoreboard) {
        const { readFreeFireScreen } = await import("@/lib/events/ocr-layout");
        const scoreboard = await readFreeFireScreen(image, "result", setStatus);
        extraction = {
          text: "",
          words: [],
          confidence: 0,
          scoreboard,
          scoreboardBatch: batch ?? job.extraction?.scoreboardBatch,
        };
      } else {
        extraction = await extractScreenshot(image, setStatus);
      }
    } catch {
      await recordRecognition(
        job.id,
        { text: "", confidence: 0, words: [] },
        "failed",
      );
      setJobs((list) =>
        list.map((item) =>
          item.id === job.id ? { ...item, failed: true } : item,
        ),
      );
      setStatus("Recognition failed. Retry this image or use manual entry.");
      return;
    }
    if (Array.isArray(job.extraction?.reviewDraft))
      extraction.reviewDraft = job.extraction.reviewDraft;
    const result = reviewExtraction(extraction, p.roster);
    const history = await recordRecognition(
      job.id,
      extraction,
      "ready",
      result,
    );
    if (history.error) {
      setStatus(history.error);
      return;
    }
    setJobs((list) =>
      list.map((item) =>
        item.id === job.id ? { ...item, extraction, failed: false } : item,
      ),
    );
    if (!Array.isArray(extraction.reviewDraft)) {
      setReviews((list) => [
        ...list.filter((item) => item.job !== job.id),
        ...result.teams.map((team) => ({
          ...team,
          job: job.id,
          confirmed: false,
        })),
      ]);
    }
    setStatus(
      result.teams.length
        ? "Review detected results before saving."
        : "No registered team was identified. Choose a team to review this screenshot.",
    );
  }
  async function assignPair(
    files: File[],
    scans: import("@/lib/events/layout-evidence").ScreenRead[],
    target: number,
    recognitionModel?: string,
    reviewDraft?: {
      teamId: string;
      placement: number;
      note: string;
      players: { id: string; kills: number | null }[];
    }[],
    lineups?: Record<string, string[]>,
  ) {
    if (!start()) return;
    setStatus("Saving original screenshots to match " + target + "…");
    const scoreboardBatch = crypto.randomUUID();
    const savedJobs: string[] = [];
    let recorded = 0;
    try {
      for (const [index, file] of files.entries()) {
        const form = new FormData();
        form.set("screenshot", file);
        const upload = await uploadRecognition(
          p.event,
          p.group,
          target,
          form,
          true,
        );
        if (!upload.id) {
          setStatus(upload.error ?? "A pair source could not be saved.");
          return;
        }
        savedJobs.push(upload.id);
        const scoreboard = scans[index];
        const outcome = await recordRecognition(
          upload.id,
          {
            text: "",
            words: [],
            confidence: 0,
            scoreboard,
            scoreboardBatch,
            recognitionModel,
            reviewDraft: upload.reviewDraft,
          },
          "ready",
          proposeScoreboard(
            scoreboard,
            lineups
              ? p.roster.filter((player) =>
                  lineups[player.teamId]?.includes(player.id),
                )
              : p.roster,
          ),
        );
        if (outcome.error) {
          setStatus(outcome.error);
          return;
        }
        recorded++;
      }
      if (reviewDraft?.length && savedJobs[0]) {
        const savedDraft = await saveRecognitionReviewDraft(
          savedJobs[0],
          reviewDraft,
        );
        if (savedDraft.error) {
          setStatus(
            "Screenshots were saved, but the reviewed corrections did not transfer. Open the shared draft and retry the correction save.",
          );
          return;
        }
      }
      if (target === p.match) window.location.reload();
      else
        setStatus(
          "Pair saved to match " +
            target +
            ". Open that match to review its draft.",
        );
    } catch {
      setStatus(
        "Only " +
          recorded +
          " pair sources were saved. Review the selected match before retrying.",
      );
    } finally {
      finish();
    }
  }
  async function upload(images: File[]) {
    if (!images.length || !start()) return;
    const errors: string[] = [];
    try {
      for (const [index, file] of images.slice(0, 20).entries()) {
        setStatus(
          "Uploading image " +
            (index + 1) +
            " of " +
            Math.min(20, images.length) +
            "…",
        );
        const form = new FormData();
        form.set("screenshot", file);
        const result = await uploadRecognition(p.event, p.group, p.match, form);
        if (!result.id) {
          errors.push(result.error ?? "Upload failed.");
          continue;
        }
        const job = { id: result.id, url: result.url ?? "" };
        setJobs((list) => [...list, job]);
        await processImage(job, file);
      }
      if (errors.length) setStatus(errors.join(" "));
    } catch {
      setStatus("Upload or recognition failed. Retry from the review queue.");
    } finally {
      finish();
    }
  }
  async function retry(job: OCRJob) {
    if (!start()) return;
    try {
      const response = await fetch(job.url);
      if (!response.ok) throw Error();
      await processImage(job, await response.blob());
    } catch {
      setStatus(
        "Could not reopen this private screenshot. Refresh for a new signed URL.",
      );
    } finally {
      finish();
    }
  }
  const complete = (r: Review) =>
    r.confirmed &&
    (r.verificationNote?.trim().length ?? 0) >= 8 &&
    !!r.placement &&
    r.players.length > 0 &&
    r.players.every(
      (player) =>
        player.kills !== null &&
        Number.isInteger(player.kills) &&
        player.kills >= 0,
    );
  async function approve(items: Review[], publish: boolean) {
    if (!items.length || items.some((item) => !complete(item))) {
      setStatus("Confirm each team, placement and player kill count.");
      return;
    }
    if (new Set(items.map((item) => item.teamId)).size !== items.length) {
      setStatus(
        "Choose only one screenshot per team. Dismiss duplicate candidates.",
      );
      return;
    }
    const ids = new Set(items.map((item) => item.teamId));
    const rows: MatchEntry[] = [
      ...saved.filter((row) => !ids.has(row.team_id)),
      ...items.map((item) => ({
        team_id: item.teamId,
        placement: item.placement!,
        kills: null,
        players: item.players.map((player) => ({
          name: player.player.ign,
          slot: player.player.slot,
          kills: player.kills!,
        })),
      })),
    ];
    if (new Set(rows.map((row) => row.placement)).size !== rows.length) {
      setStatus("Placements must be unique across approved and saved teams.");
      return;
    }
    if (
      publish &&
      p.eventTeams.some((team) => !rows.some((row) => row.team_id === team.id))
    ) {
      setStatus(
        "Approve a result for every team in the match or finish with manual entry.",
      );
      return;
    }
    if (!start()) return;
    try {
      const result = await approveRecognized(
        p.group,
        p.match,
        version,
        publish,
        rows,
        items.map((item) => ({
          team_id: item.teamId,
          recognition_id: item.job,
          verification_note: item.verificationNote!.trim(),
        })),
      );
      if (result.error) {
        setStatus(result.error);
        return;
      }
      setVersion(result.version!);
      setReviews((list) =>
        list.map((review) =>
          items.some(
            (item) => item.job === review.job && item.teamId === review.teamId,
          )
            ? { ...review, confirmed: true }
            : review,
        ),
      );
      setSaved(
        rows.map((row) => ({
          ...row,
          kills: row.players
            ? row.players.reduce((n, player) => n + player.kills, 0)
            : row.kills,
        })),
      );
      setStatus(
        publish
          ? p.tournament
            ? "Submitted for tournament approval."
            : p.strictApproval
              ? "Submitted for independent approval."
              : "Match published."
          : "Results approved and saved as a draft.",
      );
      if (publish) router.refresh();
    } catch {
      setStatus("Could not save these results. Refresh before trying again.");
    } finally {
      finish();
    }
  }
  return (
    <section className="panel space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-black">Add results from screenshots</h2>
          <p className="mt-1 text-sm text-slate-400">
            Upload the scoreboard captures for this match. Review any uncertain
            results before publishing.
          </p>
        </div>
      </div>
      {process.env.NEXT_PUBLIC_AI_RECOGNITION_BETA !== "0" && (
        <details className="settings-disclosure">
          <summary>
            AI Recognition <span className="badge">Beta</span>
          </summary>
          <div className="mt-3">
            <AiRecognitionBeta
              draftKey={p.event + ":" + p.group + ":" + p.match}
              roster={p.roster}
              teams={p.eventTeams}
              matchLineup={p.matchLineup ?? []}
              points={p.points}
              multiplier={p.multiplier}
              onSharedSave={(files, scans, model, reviewDraft, lineups) =>
                assignPair(files, scans, p.match, model, reviewDraft, lineups)
              }
            />
          </div>
        </details>
      )}
      <details className="settings-disclosure">
        <summary>Pair screenshots or manage linked rosters</summary>
        <div className="mt-3 space-y-3">
          <Link className="secondary" href="/workspace/rosters">
            Open player directory
          </Link>
          {!p.lobbyManagedSeparately && <LayoutReview kind="lobby" />}
          <LayoutReview
            kind="result"
            match={p.match}
            matchCount={p.matchCount}
            confirmPair={assignPair}
          />
          {(p.directory.length > 0 ||
            p.eventTeams.some((team) => !team.registered_team_id)) && (
            <details className="rounded-lg border border-slate-800 p-3">
              <summary className="cursor-pointer font-bold">
                Link registered teams before recognition
              </summary>
              <div className="mt-3 grid items-end gap-2 sm:grid-cols-3">
                <label>
                  Event team
                  <select
                    aria-label="Event team"
                    value={eventTeam}
                    onChange={(e) => setEventTeam(e.target.value)}
                  >
                    <option value="">Select event team</option>
                    {p.eventTeams
                      .filter((team) => !team.registered_team_id)
                      .map((team) => (
                        <option value={team.id} key={team.id}>
                          {team.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Registered roster
                  <select
                    aria-label="Registered roster"
                    value={registered}
                    onChange={(e) => setRegistered(e.target.value)}
                  >
                    <option value="">Select registered team</option>
                    {p.directory.map((team) => (
                      <option value={team.id} key={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={!eventTeam || !registered || busy}
                  onClick={async () => {
                    const result = await linkRoster(eventTeam, registered);
                    setStatus(result.error ?? "Roster linked.");
                    if (!result.error) {
                      setEventTeam("");
                      setRegistered("");
                      router.refresh();
                    }
                  }}
                >
                  Link roster
                </button>
              </div>
            </details>
          )}
          {p.directory.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="secondary"
                disabled={!registered || busy}
                onClick={async () => {
                  const answer = await addRosterToGroup(p.group, registered);
                  setStatus(
                    answer.error ??
                      "Registered team added to this match group.",
                  );
                  if (!answer.error) router.refresh();
                }}
              >
                Add selected registered team
              </button>
            </div>
          )}
          <details className="settings-disclosure">
            <summary>Screenshot format</summary>{" "}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={scoreboardMode}
                disabled={busy}
                onChange={(event) => setScoreboardMode(event.target.checked)}
              />
              Free Fire esports scoreboard layout
            </label>
          </details>
        </div>
      </details>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload([...e.dataTransfer.files]);
        }}
        className="grid min-h-32 place-items-center rounded-xl border border-dashed border-indigo-400/70 bg-indigo-500/10 p-4 text-center"
      >
        <label className="action cursor-pointer gap-2">
          <UploadCloud size={20} /> Upload screenshots
          <input
            className="sr-only"
            disabled={busy}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </label>
        <p className="text-xs text-slate-400">
          PNG, JPEG or WebP · up to 10 MB each
        </p>
      </div>
      {status && (
        <p role="status" className="rounded-lg bg-slate-950/60 p-3 text-sm">
          {busy && <progress className="mr-2 w-16" />}
          {status}
        </p>
      )}
      {jobs.map((job) => {
        const proposals = reviews.filter((item) => item.job === job.id);
        const detected = extracted.get(job.id);
        return (
          <article
            key={job.id}
            className="space-y-3 rounded-xl border border-slate-800 p-3"
          >
            <details>
              <summary className="flex cursor-pointer items-center gap-2 font-semibold">
                <Camera size={17} />
                {detected?.layout ?? "Screenshot preview"}
              </summary>
              {job.url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={job.url}
                  alt="Uploaded screenshot for recognition"
                  className="mt-3 max-h-80 w-full rounded object-contain"
                />
              )}
            </details>
            {(!job.extraction || job.failed) && (
              <button
                type="button"
                className="secondary"
                disabled={busy || !job.url}
                onClick={() => void retry(job)}
              >
                Retry recognition
              </button>
            )}
            {job.extraction && proposals.length > 0 && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void saveWork(job.id)}
              >
                Save review draft
              </button>
            )}
            {!!detected?.unmatched.length && (
              <details>
                <summary className="cursor-pointer text-sm text-amber-200">
                  Unmatched text · {detected.unmatched.length} lines
                </summary>
                <ul className="text-xs text-slate-400">
                  {detected.unmatched.slice(0, 20).map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              </details>
            )}
            {job.extraction && (
              <div className="flex flex-wrap items-end gap-2">
                <label>
                  Add missed team
                  <select
                    value={manualTeam[job.id] ?? ""}
                    onChange={(e) =>
                      setManualTeam({ ...manualTeam, [job.id]: e.target.value })
                    }
                  >
                    <option value="">Choose team</option>
                    {p.eventTeams
                      .filter(
                        (t) =>
                          p.roster.some((player) => player.teamId === t.id) &&
                          !proposals.some((item) => item.teamId === t.id),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={!manualTeam[job.id]}
                  onClick={() => {
                    const team = p.eventTeams.find(
                      (t) => t.id === manualTeam[job.id],
                    );
                    if (team)
                      setReviews((list) => [
                        ...list,
                        {
                          job: job.id,
                          teamId: team.id,
                          teamName: team.name,
                          players: [],
                          placement: null,
                          confidence: 0,
                          issues: ["Enter missing values"],
                          confirmed: false,
                        },
                      ]);
                    setManualTeam({ ...manualTeam, [job.id]: "" });
                  }}
                >
                  Review team
                </button>
              </div>
            )}
            {proposals.map((review) => {
              const total = review.players.reduce(
                (n, player) => n + (player.kills ?? 0),
                0,
              );
              const placementPoints = review.placement
                ? (p.points[review.placement - 1] ?? 0)
                : 0;
              return (
                <section
                  key={review.teamId}
                  className="space-y-3 rounded-lg bg-slate-950/60 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{review.teamName}</h3>
                      <span className="text-xs text-slate-400">
                        {review.confidence}% recognition confidence
                      </span>
                    </div>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        setReviews((list) =>
                          list.filter(
                            (item) =>
                              item.job !== review.job ||
                              item.teamId !== review.teamId,
                          ),
                        )
                      }
                    >
                      Dismiss
                    </button>
                  </div>
                  {(counts.get(review.teamId) ?? 0) > 1 && (
                    <p role="alert" className="text-sm text-amber-200">
                      This team appears in another screenshot. Dismiss the
                      duplicate before applying this batch.
                    </p>
                  )}
                  {review.issues.length > 0 && (
                    <p className="text-sm text-amber-200">
                      {review.issues.join(" · ")}
                    </p>
                  )}
                  <label>
                    Placement
                    <select
                      aria-label="Placement"
                      value={review.placement ?? ""}
                      onChange={(e) =>
                        amend(review.job, review.teamId, (item) => ({
                          ...item,
                          placement: Number(e.target.value) || null,
                          confirmed: false,
                        }))
                      }
                    >
                      <option value="">Placement missing</option>
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  {review.players.map((player) => (
                    <div
                      className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2"
                      key={player.player.id}
                    >
                      <div>
                        <p className="break-words font-semibold">
                          {player.player.ign}
                        </p>
                        <p className="text-xs text-slate-400">
                          {player.raw || "Manually selected"}{" "}
                          {player.uncertain ? "· Check match" : ""}
                        </p>
                      </div>
                      <label>
                        Kills
                        <input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          value={player.kills ?? ""}
                          onChange={(e) =>
                            amend(review.job, review.teamId, (item) => ({
                              ...item,
                              confirmed: false,
                              players: item.players.map((p) =>
                                p.player.id === player.player.id
                                  ? {
                                      ...p,
                                      kills:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                    }
                                  : p,
                              ),
                            }))
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="secondary"
                        aria-label={"Remove " + player.player.ign}
                        onClick={() =>
                          amend(review.job, review.teamId, (item) => ({
                            ...item,
                            confirmed: false,
                            players: item.players.filter(
                              (p) => p.player.id !== player.player.id,
                            ),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <label>
                    Add player or substitute
                    <select
                      value=""
                      onChange={(e) => {
                        const player = p.roster.find(
                          (p) =>
                            p.id === e.target.value &&
                            p.teamId === review.teamId,
                        );
                        if (player)
                          amend(review.job, review.teamId, (item) => ({
                            ...item,
                            confirmed: false,
                            players: [
                              ...item.players,
                              {
                                player,
                                raw: "",
                                kills: null,
                                confidence: 0,
                                region: emptyRegion,
                                uncertain: true,
                              },
                            ],
                          }));
                      }}
                    >
                      <option value="">Choose registered player</option>
                      {p.roster
                        .filter(
                          (p) =>
                            p.teamId === review.teamId &&
                            !review.players.some((r) => r.player.id === p.id),
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.ign}
                          </option>
                        ))}
                    </select>
                  </label>
                  <p className="text-sm text-slate-300">
                    {total} kills · {placementPoints} placement points ·{" "}
                    {total * p.multiplier} kill points ·{" "}
                    {placementPoints + total * p.multiplier} total
                    {review.placement === 1 ? " · Booyah" : ""}
                  </p>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={review.confirmed}
                      onChange={(e) =>
                        amend(review.job, review.teamId, (item) => ({
                          ...item,
                          confirmed: e.target.checked,
                        }))
                      }
                    />
                    I checked this team and its result against the screenshot
                  </label>
                  {review.confirmed && (
                    <label>
                      Verification note
                      <textarea
                        rows={2}
                        minLength={8}
                        maxLength={500}
                        value={review.verificationNote ?? ""}
                        onChange={(event) =>
                          amend(review.job, review.teamId, (item) => ({
                            ...item,
                            verificationNote: event.target.value,
                          }))
                        }
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || !complete(review)}
                    onClick={() => void approve([review], false)}
                  >
                    Approve team draft
                  </button>
                </section>
              );
            })}
          </article>
        );
      })}
      {!!reviews.length && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="secondary"
            disabled={busy || !reviews.every(complete)}
            onClick={() => void approve(reviews, false)}
          >
            Approve checked results
          </button>
          <button
            type="button"
            className="action"
            disabled={busy || !reviews.every(complete)}
            onClick={() => void approve(reviews, true)}
          >
            {p.tournament ? "Submit for approval" : "Publish match"}
          </button>
        </div>
      )}
    </section>
  );
}
