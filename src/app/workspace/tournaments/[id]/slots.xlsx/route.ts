import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { createSlotWorkbook } from "@/lib/events/workbook";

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
  const workbook = createSlotWorkbook([
    ["Round", "Group", "Slot", "Team"],
    ...data.map(
      (row: {
        round_name: string;
        group_name: string;
        slot: number;
        team_name: string;
      }) => [row.round_name, row.group_name, row.slot, row.team_name],
    ),
  ]);
  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="tournament-slots.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
