const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RecognitionReviewDraft = {
  teamId: string;
  placement: number | null;
  note?: string | null;
  players: { id: string; kills: number | null }[];
};

export function isRecognitionReviewDraft(
  value: unknown,
): value is RecognitionReviewDraft[] {
  if (!Array.isArray(value) || value.length > 12) return false;
  return value.every((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
    const row = raw as Record<string, unknown>;
    if (
      typeof row.teamId !== "string" ||
      !uuid.test(row.teamId) ||
      (row.placement !== null &&
        row.placement !== undefined &&
        (typeof row.placement !== "number" ||
          !Number.isInteger(row.placement) ||
          row.placement < 1 ||
          row.placement > 12)) ||
      (row.note !== null &&
        row.note !== undefined &&
        (typeof row.note !== "string" || row.note.length > 500)) ||
      !Array.isArray(row.players) ||
      row.players.length > 6
    )
      return false;
    return row.players.every((rawPlayer) => {
      if (
        !rawPlayer ||
        typeof rawPlayer !== "object" ||
        Array.isArray(rawPlayer)
      )
        return false;
      const player = rawPlayer as Record<string, unknown>;
      return (
        typeof player.id === "string" &&
        uuid.test(player.id) &&
        (player.kills === null ||
          player.kills === undefined ||
          (typeof player.kills === "number" &&
            Number.isSafeInteger(player.kills) &&
            player.kills >= 0 &&
            player.kills <= 99))
      );
    });
  });
}
