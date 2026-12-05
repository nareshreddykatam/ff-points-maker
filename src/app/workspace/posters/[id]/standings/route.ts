import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { createSlotWorkbook } from "@/lib/events/workbook";
import type { Standing } from "@/components/standings";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { client } = await requireSession();
  const query = new URL(request.url).searchParams;
  const template = query.get("template") ?? "";
  const group = query.get("group");
  const match = query.has("match") ? Number(query.get("match")) : null;
  if (
    !uuidPattern.test(id) ||
    !uuidPattern.test(template) ||
    (group && !uuidPattern.test(group)) ||
    (match !== null &&
      (!group ||
        !Number.isSafeInteger(match) ||
        match < 1 ||
        match > 2147483647))
  ) {
    return new Response("Invalid standings request", { status: 400 });
  }
  const permission = await client.rpc("poster_payload", {
    target: id,
    template,
    poster_type: match === null ? "overall" : "match",
    target_group: group,
    match_no: match,
  });
  if (permission.error)
    return new Response("Standings unavailable", { status: 403 });
  const { data, error } = await client.rpc("workspace_standings", {
    target: id,
    target_group: group,
    match_no: match,
  });
  if (error) return new Response("Standings unavailable", { status: 500 });

  const standings = data as Standing[];
  const progress = standings[0];
  const scheduled = progress?.matches_scheduled ?? 0;
  const completed = progress?.matches_completed ?? 0;
  const rows = [
    [
      scheduled > 0 && completed === scheduled ? "Final" : "Provisional",
      "Matches completed",
      completed,
      "Matches scheduled",
      scheduled,
    ],
    [
      "Rank",
      "Team",
      "MP",
      "Booyah",
      "PP",
      "Raw kills",
      "KP",
      "TP",
      "Participation",
    ],
    ...standings.map((row) => [
      row.rank ?? "",
      row.team_name,
      row.matches_played,
      row.booyahs,
      row.placement_points,
      row.raw_kills,
      row.kill_points,
      row.total_points,
      row.participation ?? "",
    ]),
  ];
  const csv = query.get("format") === "csv";
  const body = csv
    ? rows
        .map((row) =>
          row
            .map((value) => {
              if (typeof value === "number") return String(value);
              const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value)
                ? "'" + value
                : value;
              return '"' + safe.replaceAll('"', '""') + '"';
            })
            .join(","),
        )
        .join("\r\n")
    : new Uint8Array(createSlotWorkbook(rows, "Standings"));
  return new Response(body, {
    headers: {
      "Content-Type": csv
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": csv
        ? 'attachment; filename="standings.csv"'
        : 'attachment; filename="standings.xlsx"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
