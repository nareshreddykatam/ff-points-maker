import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { client } = await requireSession();
  if (!uuidPattern.test(id))
    return new Response("Invalid tournament", { status: 400 });
  const { data, error } = await client.rpc("tournament_slot_export", {
    target: id,
  });
  if (error)
    return new Response("Export unavailable", {
      status: error.code === "42501" ? 403 : 500,
    });
  const cell = (value: unknown) => {
    const raw = String(value ?? "");
    return (
      '"' +
      (/^[\s]*[=+\-@]/.test(raw) ? "'" : "") +
      raw.replaceAll('"', '""') +
      '"'
    );
  };
  const csv = [
    "Round,Group,Slot,Team",
    ...data.map((row: Record<string, unknown>) =>
      [row.round_name, row.group_name, row.slot, row.team_name]
        .map(cell)
        .join(","),
    ),
  ].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="tournament-slots.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
