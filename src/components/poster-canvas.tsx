"use client";

import {
  isTeamLeaderboard,
  teamLeaderboardMetrics,
} from "@/lib/posters/team-leaderboards";
import { useEffect, useRef, useState } from "react";
import {
  isPosterMappingV2,
  renderPosterV2,
  type PosterMappingV2,
} from "@/lib/posters/mapping-v2";

export type PosterRow = {
  rank: number | null;
  slot_number?: number;
  team_id: string;
  team_name: string;
  matches_played?: number;
  raw_kills?: number;
  context?: string;
  booyahs?: number;
  placement_points?: number;
  kill_points?: number;
  total_points?: number;
  qualified?: boolean;
  roster?: string[];
  tags?: string[];
};
export type PosterData = {
  event_name: string;
  date: string;
  organiser_name?: string;
  stage?: string;
  event_time?: string;
  provisional?: boolean;
  achievement_title?: string;
  round?: string;
  group?: string;
  match?: number;
  rows: PosterRow[];
  version: number;
  design: Record<string, unknown>;
  logos: Record<string, string>;
  backgroundUrl?: string;
  sponsorUrl?: string;
  templateUrl?: string;
};

const dimensions = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080],
} as const;
const title: Record<string, string> = {
  overall: "Overall standings",
  match: "Match results",
  qualification: "Qualification",
  slots: "Slot List",
  team_cards: "Team Card",
  team_intro: "Team Introduction",
  certificate: "Certificate",
  roadmap: "Tournament Roadmap",
  players: "Top fraggers",
};

async function loadImage(url?: string) {
  if (!url) return null;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

type PosterCanvasProps = {
  data: PosterData;
  kind: string;
  downloadTarget?: { event: string; template: string };
};

export function PosterCanvas(props: PosterCanvasProps) {
  const mapping = props.data.design.mapping;
  if (isPosterMappingV2(mapping))
    return <MappedPosterCanvas {...props} mapping={mapping} />;
  return <LegacyPosterCanvas {...props} />;
}

function MappedPosterCanvas({
  data,
  kind,
  mapping,
}: PosterCanvasProps & { mapping: PosterMappingV2 }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [completeKey, setCompleteKey] = useState("");
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(
    null,
  );
  const renderKey = `${data.version}|${data.templateUrl ?? "missing"}|${JSON.stringify(mapping)}`;
  useEffect(() => {
    let aborted = false;
    if (!data.templateUrl)
      return () => {
        aborted = true;
      };
    void renderPosterV2(
      data.templateUrl,
      mapping,
      data as PosterData & { rows: (PosterRow & Record<string, unknown>)[] },
    )
      .then(async (output) => {
        if (aborted) return;
        const bitmap = await createImageBitmap(output);
        const target = canvas.current;
        if (target) {
          target.width = bitmap.width;
          target.height = bitmap.height;
          const context = target.getContext("2d");
          if (context) context.drawImage(bitmap, 0, 0);
        }
        bitmap.close();
        setBlob(output);
        setCompleteKey(renderKey);
        setFailed(null);
      })
      .catch((reason: unknown) => {
        if (!aborted)
          setFailed({
            key: renderKey,
            message:
              reason instanceof Error
                ? reason.message
                : "Poster rendering failed.",
          });
      });
    return () => {
      aborted = true;
    };
  }, [data, mapping, renderKey]);
  const filename = `${data.event_name}-${kind}-custom`
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 110);
  function preview() {
    if (!blob || completeKey !== renderKey) return;
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 300000);
  }
  function download() {
    if (!blob || completeKey !== renderKey) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename + ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  return (
    <section className="panel grid gap-4">
      {data.provisional && <p role="status">Provisional standings</p>}
      <div className="flex flex-wrap gap-2">
        <button
          className="action"
          disabled={completeKey !== renderKey}
          onClick={download}
        >
          Download PNG
        </button>
        <button
          className="secondary"
          disabled={completeKey !== renderKey}
          onClick={preview}
        >
          Open image preview
        </button>
      </div>
      {!data.templateUrl && (
        <p role="alert">This mapping has no private source template image.</p>
      )}
      {failed?.key === renderKey && <p role="alert">{failed.message}</p>}
      {data.rows.length ? (
        <canvas
          ref={canvas}
          className="mx-auto max-h-[76vh] max-w-full object-contain"
          role="img"
          aria-label="Custom mapped poster preview"
        />
      ) : (
        <p>No result rows are available for this poster.</p>
      )}
    </section>
  );
}

function LegacyPosterCanvas({ data, kind, downloadTarget }: PosterCanvasProps) {
  const leaderboard = isTeamLeaderboard(kind)
    ? teamLeaderboardMetrics[kind]
    : null;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState<Blob | null>(null);
  const [exporting, setExporting] = useState(false);
  const [shareable, setShareable] = useState(false);
  const [displayTitle, setDisplayTitle] = useState(data.event_name);
  const [customBackground, setCustomBackground] = useState("");
  const [customSponsor, setCustomSponsor] = useState("");
  useEffect(
    () => () => {
      if (customBackground) URL.revokeObjectURL(customBackground);
    },
    [customBackground],
  );
  useEffect(
    () => () => {
      if (customSponsor) URL.revokeObjectURL(customSponsor);
    },
    [customSponsor],
  );
  const [fontChoice, setFontChoice] = useState("template");
  const [orientation, setOrientation] =
    useState<keyof typeof dimensions>("landscape");
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [accent, setAccent] = useState(
    typeof data.design.accent === "string" ? data.design.accent : "#bef264",
  );
  const pageSize =
    kind === "warheads"
      ? 3
      : orientation === "landscape"
        ? data.rows.length >= 13 && data.rows.length <= 16
          ? 16
          : 12
        : orientation === "square"
          ? 16
          : 22;
  const pageCount =
    kind === "warheads"
      ? 1
      : Math.max(1, Math.ceil(data.rows.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  useEffect(() => {
    let aborted = false;
    const element = canvas.current;
    if (!element) return;
    const rows = data.rows.slice(current * pageSize, (current + 1) * pageSize);
    void (async () => {
      const [bg, sponsor, ...logos] = await Promise.all([
        loadImage(customBackground || data.backgroundUrl),
        loadImage(customSponsor || data.sponsorUrl),
        ...["event", "organisation", ...rows.map((row) => row.team_id)].map(
          (key) => loadImage(data.logos[key]),
        ),
      ]);
      if (aborted) return;
      const context = element.getContext("2d");
      if (!context) return;
      const [width, height] = dimensions[orientation];
      element.width = width;
      element.height = height;
      const pad = Math.round(width * 0.06);
      const font =
        fontChoice === "template"
          ? data.design.font === "Georgia"
            ? "Georgia"
            : "system-ui"
          : fontChoice;
      const fg =
        typeof data.design.text === "string" ? data.design.text : "#f4f8f0";
      const bgColor =
        typeof data.design.background === "string"
          ? data.design.background
          : "#111713";
      const fill = (
        color: string,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        context.fillStyle = color;
        context.fillRect(x, y, w, h);
      };
      const text = (
        value: string,
        x: number,
        y: number,
        size: number,
        max: number,
        bold = false,
        align: CanvasTextAlign = "left",
        color = fg,
      ) => {
        context.fillStyle = color;
        context.textAlign = align;
        context.font = `${bold ? "bold" : "normal"} ${size}px ${font}`;
        const chars = [...value];
        let shortened = false;
        while (
          chars.length &&
          context.measureText(chars.join("") + (shortened ? "…" : "")).width >
            max
        ) {
          chars.pop();
          shortened = true;
        }
        context.fillText(chars.join("") + (shortened ? "…" : ""), x, y, max);
      };
      const image = (
        source: HTMLImageElement | null,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        if (!source) return;
        const scale = Math.min(
          w / source.naturalWidth,
          h / source.naturalHeight,
        );
        const iw = source.naturalWidth * scale,
          ih = source.naturalHeight * scale;
        context.drawImage(source, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      };
      fill(bgColor, 0, 0, width, height);
      if (bg) {
        image(bg, 0, 0, width, height);
        context.globalAlpha = 0.9;
        fill(bgColor, 0, 0, width, height);
        context.globalAlpha = 1;
      }
      fill(
        accent,
        pad,
        72,
        data.design.style === "minimal" ? 58 : width - pad * 2,
        6,
      );
      text(
        (leaderboard?.title ?? title[kind] ?? "Results") +
          (data.provisional ? " · Provisional" : ""),
        pad,
        130,
        36,
        width - pad * 2,
        true,
        "left",
        accent,
      );
      text(
        displayTitle,
        pad,
        204,
        Math.min(72, width * 0.056),
        width - pad * 2 - 170,
        true,
      );
      text(
        [
          data.organiser_name,
          data.stage,
          data.round,
          data.group,
          data.match ? `Match ${data.match}` : null,
          data.date,
          data.event_time ? data.event_time.slice(0, 5) + " IST" : null,
        ]
          .filter(Boolean)
          .join("  ·  "),
        pad,
        253,
        28,
        width - pad * 2 - 170,
      );
      image(logos[0], width - pad - 86, 112, 86, 86);
      image(logos[1], width - pad - 174, 112, 80, 86);
      const featured =
        kind === "team_cards" ||
        kind === "team_intro" ||
        kind === "certificate";
      if (kind === "warheads" && rows.length) {
        const panel = width - pad * 2;
        const base = height - 150;
        const runway = base - 310;
        const gutter = Math.round(panel * 0.018);
        const lane = (panel - gutter * 2) / 3;
        for (const [position, index] of [1, 0, 2].entries()) {
          const row = rows[index];
          if (!row) continue;
          const left = pad + position * (lane + gutter);
          const center = left + lane / 2;
          const y = 320 + index * Math.round(runway * 0.09);
          const colors = ["#fbbf24", "#cbd5e1", "#fdba74"];
          const tier = colors[index];
          context.globalAlpha = 0.16;
          fill(tier, left, y, lane, base - y);
          context.globalAlpha = 1;
          fill(tier, left, y, lane, 6);
          text(
            String(row.rank ?? "—"),
            center,
            y + 60,
            43,
            lane - 20,
            true,
            "center",
            tier,
          );
          const logoSize = Math.min(98, lane * 0.28);
          image(
            logos[index + 2],
            center - logoSize / 2,
            y + 76,
            logoSize,
            logoSize,
          );
          text(
            row.team_name,
            center,
            y + 110 + logoSize,
            Math.min(38, lane * 0.105),
            lane - 22,
            true,
            "center",
          );
          text(
            String(row.total_points ?? 0) + " pts",
            center,
            base - 63,
            40,
            lane - 25,
            true,
            "center",
            tier,
          );
          text(
            (row.matches_played ?? 0) + " MP · " + (row.booyahs ?? 0) + " wins",
            center,
            base - 22,
            Math.min(22, lane * 0.09),
            lane - 20,
            false,
            "center",
          );
        }
      } else if (featured && rows[0]) {
        const row = rows[0];
        const panel = width - 2 * pad;
        const start = 315;
        const bottom = height - 145;
        const certificate = kind === "certificate";
        context.globalAlpha = 0.12;
        fill(accent, pad, start, panel, bottom - start);
        context.globalAlpha = 1;
        fill(accent, pad, start, 7, bottom - start);
        fill(accent, pad + panel - 7, start, 7, bottom - start);
        const center = width / 2;
        const teamLogo = logos[2];
        const hasLogo = Boolean(teamLogo);
        const markSize = Math.min(140, (bottom - start) * 0.24);
        image(teamLogo, center - markSize / 2, start + 30, markSize, markSize);
        const label = start + (hasLogo ? markSize + 100 : 112);
        text(
          row.team_name,
          center,
          label,
          Math.min(width * 0.065, 82),
          panel - 78,
          true,
          "center",
        );
        if (certificate) {
          fill(accent, center - 55, label + 32, 110, 4);
          text(
            data.achievement_title ?? "Participation",
            center,
            label + 110,
            Math.min(46, width * 0.042),
            panel - 90,
            true,
            "center",
            accent,
          );
        } else {
          const roster = row.roster ?? [];
          const columns = width >= 1400 ? 2 : 1;
          const lane = (panel - 100) / columns;
          const available = bottom - label - 104;
          const lineHeight = Math.min(
            65,
            Math.floor(
              available / Math.max(1, Math.ceil(roster.length / columns)),
            ),
          );
          if (roster.length) {
            roster.forEach((name, i) => {
              const left = pad + 45 + (i % columns) * lane;
              const y = label + 28 + Math.floor(i / columns) * lineHeight;
              context.globalAlpha = 0.09;
              fill(fg, left, y, lane - 15, lineHeight - 4);
              context.globalAlpha = 1;
              text(
                name,
                left + 14,
                y + lineHeight * 0.72,
                Math.min(29, lineHeight * 0.6),
                lane - 43,
                true,
              );
            });
          }
          if (row.tags?.length) {
            text(
              row.tags.join("  ·  "),
              center,
              bottom - 26,
              22,
              panel - 75,
              false,
              "center",
              accent,
            );
          }
        }
      } else {
        const table = width - 2 * pad;
        const top = 326;
        const rowHeight = Math.floor((height - top - 118) / (pageSize + 1));
        const rankX = pad + 20,
          teamX = pad + table * 0.11;
        const logoSize = Math.min(rowHeight - 10, 42);
        const rowFont = Math.min(26, Math.floor(rowHeight * 0.68));
        const teamW =
          table *
            (leaderboard
              ? 0.6
              : kind === "slots"
                ? 0.51
                : kind === "qualification" || kind === "roadmap"
                  ? 0.32
                  : 0.39) -
          logoSize -
          24;
        const headings = leaderboard
          ? ["MP", leaderboard.label]
          : kind === "slots"
            ? ["Group"]
            : kind === "roadmap"
              ? ["Round format"]
              : kind === "qualification"
                ? ["Total", "Status"]
                : kind === "players"
                  ? ["Matches", "Avg kills", "Kills", "Total kills"]
                  : ["MP", "Booyah", "PP", "KP", "TP"];
        const offsets = leaderboard
          ? [0.73, 0.97]
          : kind === "slots" || kind === "roadmap"
            ? [0.97]
            : kind === "qualification"
              ? [0.72, 0.97]
              : kind === "players"
                ? [0.62, 0.735, 0.85, 0.97]
                : [0.53, 0.64, 0.75, 0.86, 0.97];
        fill(accent, pad, top, table, rowHeight);
        text(
          kind === "slots" ? "Slot" : "Rank",
          rankX,
          top + rowHeight * 0.7,
          23,
          table * 0.09,
          true,
          "left",
          "#101317",
        );
        text(
          kind === "roadmap" ? "Round" : "Team",
          teamX,
          top + rowHeight * 0.7,
          23,
          teamW,
          true,
          "left",
          "#101317",
        );
        headings.forEach((heading, i) =>
          text(
            heading,
            pad + table * offsets[i],
            top + rowHeight * 0.7,
            23,
            table * (leaderboard ? 0.24 : 0.18),
            true,
            "right",
            "#101317",
          ),
        );
        rows.forEach((row, index) => {
          const y = top + (index + 1) * rowHeight;
          if (index % 2 === 0) {
            context.globalAlpha = 0.065;
            fill(fg, pad, y, table, rowHeight);
            context.globalAlpha = 1;
          }
          text(
            String(row.rank ?? "—"),
            rankX,
            y + rowHeight * 0.7,
            rowFont,
            table * 0.09,
            true,
          );
          image(
            logos[index + 2],
            teamX,
            y + (rowHeight - logoSize) / 2,
            logoSize,
            logoSize,
          );
          text(
            kind === "players" && row.context
              ? row.team_name + " · " + row.context
              : row.team_name,
            teamX + logoSize + 10,
            y + rowHeight * 0.7,
            rowFont,
            teamW,
            true,
          );
          const values = leaderboard
            ? [row.matches_played, row[leaderboard.field]]
            : kind === "slots" || kind === "roadmap"
              ? [row.context ?? ""]
              : kind === "qualification"
                ? [row.total_points, row.qualified ? "Qualified" : "Eliminated"]
                : [
                    ...(kind === "players" ? [] : [row.matches_played]),
                    row.booyahs,
                    row.placement_points,
                    row.kill_points,
                    row.total_points,
                  ];
          values.forEach((value, i) =>
            text(
              String(value ?? "—"),
              pad + table * offsets[i],
              y + rowHeight * 0.7,
              Math.min(25, rowFont),
              kind === "roadmap"
                ? table * 0.53
                : kind === "slots"
                  ? table * 0.36
                  : table * 0.14,
              i === values.length - 1,
              "right",
            ),
          );
        });
      }
      text(
        `FF POINTS MAKER   ·   ${current + 1} / ${pageCount}`,
        pad,
        height - 44,
        22,
        width - pad * 2,
        true,
        "left",
        accent,
      );
      image(sponsor, width - pad - 150, height - 95, 150, 65);
      element.toBlob((blob) => {
        if (aborted) return;
        if (!blob) {
          setError("PNG encoding failed.");
          return;
        }
        setRendered(blob);
        setShareable(
          Boolean(
            navigator.canShare?.({
              files: [new File([blob], "poster.png", { type: "image/png" })],
            }),
          ),
        );
        setReady(true);
      }, "image/png");
    })().catch(() => {
      if (!aborted) setError("Poster rendering failed.");
    });
    return () => {
      aborted = true;
    };
  }, [
    accent,
    current,
    data,
    kind,
    leaderboard,
    orientation,
    fontChoice,
    pageCount,
    pageSize,
    displayTitle,
    customBackground,
    customSponsor,
  ]);

  const filename =
    [displayTitle, kind, orientation, String(current + 1)]
      .join("-")
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 110) + ".png";
  function openImage() {
    if (!rendered) return;
    const url = URL.createObjectURL(rendered);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 300000);
  }
  async function share() {
    if (!rendered) return;
    try {
      await navigator.share({
        files: [new File([rendered], filename, { type: "image/png" })],
        title: displayTitle,
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setError("Sharing failed. Try opening the preview.");
    }
  }
  async function download() {
    if (!rendered) return;
    setError("");
    setExporting(true);
    try {
      if (downloadTarget && canvas.current) {
        const form = document.createElement("form");
        form.method = "post";
        form.action =
          "/workspace/posters/" + downloadTarget.event + "/download";
        form.enctype = "multipart/form-data";
        for (const [name, value] of Object.entries({
          template: downloadTarget.template,
          filename,
          image: canvas.current.toDataURL("image/png"),
        })) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = name;
          input.value = value;
          form.append(input);
        }
        document.body.append(form);
        form.submit();
        form.remove();
      } else {
        const url = URL.createObjectURL(rendered);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch {
      setError(
        "Download could not start. Open the image preview and save it from your browser.",
      );
    } finally {
      setTimeout(() => setExporting(false), 700);
    }
  }
  return (
    <section className="panel grid gap-4">
      <details className="rounded-lg border border-slate-800 p-3">
        <summary className="cursor-pointer font-bold">Customise poster</summary>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <label>
            Event title
            <input
              maxLength={120}
              value={displayTitle}
              onChange={(e) => {
                setReady(false);
                setDisplayTitle(e.target.value);
              }}
            />
          </label>
          <label>
            Typeface
            <select
              value={fontChoice}
              onChange={(event) => {
                setReady(false);
                setFontChoice(event.target.value);
              }}
            >
              <option value="template">Template font</option>
              <option value="system-ui">Sans serif</option>
              <option value="Georgia">Serif</option>
            </select>
          </label>
          <label>
            Background image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  setReady(false);
                  setCustomBackground(URL.createObjectURL(e.target.files[0]));
                }
              }}
            />
          </label>
          <label>
            Sponsor logo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  setReady(false);
                  setCustomSponsor(URL.createObjectURL(e.target.files[0]));
                }
              }}
            />
          </label>
          <label>
            Orientation
            <select
              value={orientation}
              onChange={(e) => {
                setReady(false);
                setPage(0);
                setOrientation(e.target.value as keyof typeof dimensions);
              }}
            >
              {Object.keys(dimensions).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Accent
            <input
              className="h-10"
              type="color"
              value={accent}
              onChange={(e) => {
                setReady(false);
                setAccent(e.target.value);
              }}
            />
          </label>
          {pageCount > 1 && (
            <label>
              Poster page
              <select
                value={current}
                onChange={(e) => {
                  setReady(false);
                  setPage(Number(e.target.value));
                }}
              >
                {Array.from({ length: pageCount }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1} of {pageCount}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="action disabled:opacity-50"
          onClick={download}
          disabled={!ready || !data.rows.length || exporting}
        >
          {exporting ? "Preparing download…" : "Download PNG"}
        </button>
        {shareable && (
          <button
            type="button"
            className="secondary"
            onClick={() => void share()}
            disabled={!ready}
          >
            Share image
          </button>
        )}
        <button
          type="button"
          className="secondary"
          disabled={!ready}
          onClick={openImage}
        >
          Open image preview
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data.rows.length ? (
        <canvas
          className="mx-auto max-h-[76vh] max-w-full object-contain"
          ref={canvas}
          role="img"
          aria-label={`${title[kind]} poster preview`}
        />
      ) : (
        <p>No result rows are available for this poster.</p>
      )}
    </section>
  );
}
