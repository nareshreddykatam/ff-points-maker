"use server";
import { recognitionEnabled } from "@/lib/events/recognition-feature";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import type { MatchEntry } from "@/lib/events/player-entry";
import type { Extraction } from "@/lib/events/recognition";
import { isRecognitionReviewDraft } from "@/lib/events/review-draft";

export async function uploadRecognition(
  event: string,
  group: string,
  match: number,
  form: FormData,
  reuseSource = false,
) {
  if (!recognitionEnabled) throw Error("Recognition is unavailable.");
  const { client, userId } = await requireSession();
  const file = form.get("screenshot");
  if (
    !uuidPattern.test(event) ||
    !uuidPattern.test(group) ||
    !Number.isInteger(match) ||
    match < 1 ||
    !(file instanceof File) ||
    file.size < 1 ||
    file.size > 10485760 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    return { error: "Choose PNG, JPEG or WebP images up to 10 MB each." };
  const digest = Buffer.from(
    await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
  ).toString("hex");
  const duplicate = await client
    .from("screenshot_recognition")
    .select("id,extraction")
    .eq("event_id", event)
    .eq("group_id", group)
    .eq("match_number", match)
    .eq("digest", digest)
    .maybeSingle();
  if (duplicate.data) {
    if (reuseSource)
      return {
        id: duplicate.data.id,
        reviewDraft: duplicate.data.extraction?.reviewDraft,
      };
    return { error: "This screenshot is already in the review queue." };
  }
  const object = [event, group, match, "ocr-" + crypto.randomUUID()].join("/");
  const storage = client.storage.from("match-screenshots");
  const uploaded = await storage.upload(object, file, {
    contentType: file.type,
  });
  if (uploaded.error) return { error: "Private screenshot upload failed." };
  const { data, error } = await client.rpc("add_recognition_image", {
    target_group: group,
    match_no: match,
    path: object,
    fingerprint: digest,
  });
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "The screenshot could not be added to this match.",
    };
  const signed = await storage.createSignedUrl(object, 600);
  return { id: String(data), url: signed.data?.signedUrl ?? "", actor: userId };
}

export async function recordRecognition(
  id: string,
  extraction: Extraction,
  status: "ready" | "failed",
  matches: unknown = [],
) {
  if (!recognitionEnabled) throw Error("Recognition is unavailable.");
  const { client } = await requireSession();
  if (
    !uuidPattern.test(id) ||
    !extraction ||
    typeof extraction.text !== "string" ||
    extraction.text.length > 50000 ||
    !Array.isArray(extraction.words) ||
    extraction.words.length > 2000
  )
    return { error: "Recognition data is invalid." };
  const { error } = await client.rpc("save_recognition_extraction", {
    target: id,
    payload: { status, ...extraction, matches },
  });
  return error ? { error: "Recognition history could not be saved." } : {};
}

export async function approveRecognized(
  group: string,
  match: number,
  version: number,
  publish: boolean,
  rows: MatchEntry[],
  sources: {
    team_id: string;
    recognition_id: string;
    verification_note: string;
  }[],
) {
  if (!recognitionEnabled) throw Error("Recognition is unavailable.");
  const { client } = await requireSession();
  if (
    !uuidPattern.test(group) ||
    !Number.isInteger(match) ||
    match < 1 ||
    !Number.isInteger(version) ||
    version < 0 ||
    !Array.isArray(rows) ||
    !Array.isArray(sources) ||
    !rows.length ||
    rows.length > 12 ||
    sources.length > 12 ||
    rows.some(
      (row) =>
        !row ||
        !uuidPattern.test(row.team_id) ||
        !Number.isInteger(row.placement) ||
        row.placement < 1 ||
        row.placement > 12,
    ) ||
    sources.some(
      (source) =>
        !source ||
        !uuidPattern.test(source.team_id) ||
        !uuidPattern.test(source.recognition_id) ||
        typeof source.verification_note !== "string" ||
        source.verification_note.trim().length < 8 ||
        source.verification_note.trim().length > 500,
    )
  )
    return { error: "Check the teams, placements and screenshot sources." };
  const { data, error } = await client.rpc("approve_recognition_results", {
    target_group: group,
    match_no: match,
    expected_version: version,
    publish,
    rows,
    sources,
  });
  return error
    ? {
        error:
          error.code === "P0001"
            ? error.message
            : error.code === "23505"
              ? "A team, player or placement was duplicated."
              : "Could not save the reviewed results.",
      }
    : { version: Number(data) };
}

export async function saveRecognitionReviewDraft(
  job: string,
  edits: unknown[],
) {
  if (!uuidPattern.test(job) || !isRecognitionReviewDraft(edits))
    return { error: "Check the review draft." };
  if (!recognitionEnabled) throw Error("Recognition is unavailable.");
  const { client } = await requireSession();
  const { error } = await client.rpc("save_recognition_review_draft", {
    target: job,
    edits,
  });
  return error ? { error: "Could not save this review draft." } : {};
}
