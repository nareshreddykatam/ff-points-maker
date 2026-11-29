export type Region = { x0: number; x1: number; y0: number; y1: number };
export type Word = { text: string; confidence: number; bbox: Region };
export type Extraction = {
  text: string;
  confidence: number;
  words: Word[];
  scoreboard?: import("./layout-evidence.ts").ScreenRead;
  scoreboardBatch?: string;
  recognitionModel?: string;
  reviewDraft?: unknown;
};
export type Candidate = {
  id: string;
  teamId: string;
  teamName: string;
  ign: string;
  uid?: string | null;
  aliases?: string[];
  tag?: string | null;
  slot: number;
  substitute?: boolean;
};
export type Detection = {
  player: Candidate;
  groupNumber?: number;
  rowIndex?: number;
  raw: string;
  kills: number | null;
  confidence: number;
  killConfidence?: number;
  identityMethod?: "ocr-exact" | "ocr-alias" | "ocr-similar" | "visual" | "hybrid";
  identityScore?: number;
  identityMargin?: number;
  visualScore?: number;
  textScore?: number;
  region: Region;
  killRegion?: Region;
  nameSource?: number;
  killSource?: number;
  uncertain: boolean;
};
export type Proposal = {
  teamId: string;
  teamName: string;
  players: Detection[];
  placement: number | null;
  confidence: number;
  issues: string[];
};

export function normalizeIgn(input: string) {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}
export function ocrForm(input: string) {
  return normalizeIgn(input).replace(/[0o]/g, "o").replace(/[1il]/g, "l");
}
export function similarity(left: string, right: string) {
  if (!left || !right) return 0;
  const a = [...left],
    b = [...right];
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++)
      next.push(
        Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(a[i] !== b[j])),
      );
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
const mid = (word: Word) => (word.bbox.x0 + word.bbox.x1) / 2;
const y = (word: Word) => (word.bbox.y0 + word.bbox.y1) / 2;

export function recognizeRoster(
  extraction: Extraction,
  roster: Candidate[],
): {
  layout: string;
  teams: Proposal[];
  unmatched: string[];
  teamHints: string[];
} {
  const lines: Word[][] = [];
  for (const word of [...extraction.words].sort((a, b) => y(a) - y(b))) {
    const line = lines.find(
      (items) =>
        Math.abs(y(items[0]) - y(word)) <=
        Math.max(
          4,
          Math.min(
            items[0].bbox.y1 - items[0].bbox.y0,
            word.bbox.y1 - word.bbox.y0,
          ) * 0.55,
        ),
    );
    if (line) line.push(word);
    else lines.push([word]);
  }
  const headers = extraction.words.filter((word) =>
    /^(kills?|eliminations?|frags?)$/i.test(word.text),
  );
  const byTeam = new Map<string, Proposal>();
  const unmatched: string[] = [];
  for (const row of lines) {
    row.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const text = row.map((word) => word.text).join(" ");
    const uid = text.match(/\bUID\s*[:#]?\s*(\d{4,24})\b/i)?.[1];
    const header = headers
      .filter((w) => y(w) < y(row[0]))
      .sort((a, b) => y(b) - y(a))[0];
    const numerics = row.filter((w) => /^\d{1,2}$/.test(w.text));
    const numeric = header
      ? numerics.sort(
          (a, b) =>
            Math.abs(mid(a) - mid(header)) - Math.abs(mid(b) - mid(header)),
        )[0]
      : undefined;
    const validNumeric =
      numeric &&
      Math.abs(mid(numeric) - mid(header)) <
        Math.max(24, header.bbox.x1 - header.bbox.x0);
    const pieces = row
      .filter((w) => w !== numeric && !/^\d+$/.test(w.text))
      .flatMap((word, index, words) => [
        word.text,
        words
          .slice(index, index + 2)
          .map((w) => w.text)
          .join(""),
      ]);
    const scored = roster
      .map((player) => {
        const names = [player.ign, ...(player.aliases ?? [])]
          .map(normalizeIgn)
          .filter(Boolean);
        let score = 0;
        if (uid && player.uid === uid) score = 1;
        else
          for (const part of pieces)
            for (const name of names) {
              const normalized = normalizeIgn(part);
              if (name === normalized) score = Math.max(score, 0.99);
              else if (name.length >= 4 && normalized.length >= 4)
                score = Math.max(
                  score,
                  similarity(ocrForm(name), ocrForm(normalized)) * 0.89,
                );
            }
        if (
          score > 0 &&
          score < 0.99 &&
          player.tag &&
          normalizeIgn(text).includes(normalizeIgn(player.tag))
        )
          score = Math.min(0.94, score + 0.04);
        return { player, score };
      })
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (
      !best ||
      best.score < 0.72 ||
      best.score - (scored[1]?.score ?? 0) < 0.055
    ) {
      if (numerics.length && header && text.trim().length > 2)
        unmatched.push(text);
      continue;
    }
    const confidence = Math.round(
      Math.min(
        best.score * 100,
        ...row
          .filter((w) => w === numeric || pieces.includes(w.text))
          .map((w) => w.confidence),
      ),
    );
    const proposal = byTeam.get(best.player.teamId) ?? {
      teamId: best.player.teamId,
      teamName: best.player.teamName,
      players: [],
      placement: null,
      confidence: 0,
      issues: [],
    };
    if (proposal.players.some((p) => p.player.id === best.player.id)) {
      proposal.issues.push(`Repeated detection for ${best.player.ign}`);
      continue;
    }
    proposal.players.push({
      player: best.player,
      raw: text,
      kills: validNumeric ? Number(numeric.text) : null,
      confidence,
      uncertain: best.score < 0.99 || confidence < 80,
      region: {
        x0: row[0].bbox.x0,
        x1: row.at(-1)!.bbox.x1,
        y0: Math.min(...row.map((w) => w.bbox.y0)),
        y1: Math.max(...row.map((w) => w.bbox.y1)),
      },
    });
    byTeam.set(proposal.teamId, proposal);
  }
  const teams = [...byTeam.values()];
  const placement =
    extraction.text.match(
      /\b(?:placement|place|rank)\s*[:#]?\s*(1[0-2]|[1-9])\b/i,
    )?.[1] ??
    extraction.text.match(
      /^\s*#\s*(1[0-2]|[1-9])\s*\/\s*(?:1[0-2]|[1-9])\s*$/m,
    )?.[1];
  const teamHints = [
    ...extraction.text.matchAll(
      /^\s*(?:team(?: name| tag)?|tag)\s*:\s*([^\r\n]{1,80})/gim,
    ),
  ]
    .map((match) => match[1].trim())
    .filter(Boolean);
  for (const team of teams) {
    if (
      teams.length === 1 &&
      (placement || /\bBOOYAH\b/i.test(extraction.text))
    )
      team.placement = placement ? Number(placement) : 1;
    if (team.placement === null) team.issues.push("Placement not confirmed");
    if (team.players.some((p) => p.kills === null))
      team.issues.push("One or more kill values need review");
    if (team.players.some((p) => p.uncertain))
      team.issues.push("Check uncertain player matches");
    team.confidence = Math.min(...team.players.map((p) => p.confidence));
  }
  return {
    layout:
      teams.length > 1
        ? "Multi-team scoreboard"
        : headers.length
          ? "Player kills scoreboard"
          : "Unclassified screenshot",
    teams,
    unmatched,
    teamHints,
  };
}
