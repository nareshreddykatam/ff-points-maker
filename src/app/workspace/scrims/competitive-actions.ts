"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";

export async function setCompetitiveApproval(
  event: string,
  route: "scrims" | "tournaments",
  form: FormData,
) {
  if (!uuidPattern.test(event) || !["scrims", "tournaments"].includes(route))
    return;
  const { client } = await requireSession();
  const { error } = await client.rpc("set_event_strict_approval", {
    target: event,
    enabled: form.get("strict") === "on",
  });
  redirect(
    "/workspace/" +
      route +
      "/" +
      event +
      "?notice=" +
      (error ? "strict-error" : "strict-saved"),
  );
}

export async function approveScrimRevision(
  event: string,
  group: string,
  match: number,
  version: number,
) {
  if (
    !uuidPattern.test(event) ||
    !uuidPattern.test(group) ||
    !Number.isSafeInteger(match) ||
    match < 1 ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    return;
  const { client } = await requireSession();
  const { error } = await client.rpc("approve_scrim_revision", {
    target_group: group,
    match_no: match,
    target_version: version,
  });
  redirect(
    "/workspace/scrims/" +
      event +
      "?match=" +
      match +
      "&notice=" +
      (error ? "approval-error" : "approved"),
  );
}
