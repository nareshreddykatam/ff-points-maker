"use client";

import { useEffect, useRef, useState } from "react";

export type PosterRow = {
  rank: number;
  team_id: string;
  team_name: string;
  context?: string;
  booyahs?: number;
  placement_points?: number;
  kill_points?: number;
  total_points?: number;
  qualified?: boolean;
};
export type PosterData = {
  event_name: string;
  date: string;
  round?: string;
  group?: string;
  match?: number;
  rows: PosterRow[];
  version: number;
  design: Record<string, string>;
  logos: Record<string, string>;
  backgroundUrl?: string;
  sponsorUrl?: string;
};

const dimensions = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1440, 1440],
} as const;
const title: Record<string, string> = {
  overall: "Overall standings",
  match: "Match results",
  qualification: "Qualification",
  slots: "Group slots",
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

export function PosterCanvas({
  data,
  kind,
}: {
  data: PosterData;
  kind: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [orientation, setOrientation] =
    useState<keyof typeof dimensions>("landscape");
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [accent, setAccent] = useState(data.design.accent ?? "#bef264");
  const pageSize =
    orientation === "landscape" ? 12 : orientation === "square" ? 16 : 22;
  const pageCount = Math.max(1, Math.ceil(data.rows.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  useEffect(() => {
    let aborted = false;
    const element = canvas.current;
    if (!element) return;
    const rows = data.rows.slice(current * pageSize, (current + 1) * pageSize);
    void (async () => {
      const [bg, sponsor, ...logos] = await Promise.all([
        loadImage(data.backgroundUrl),
        loadImage(data.sponsorUrl),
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
      const font = data.design.font === "Georgia" ? "Georgia" : "system-ui";
      const fg = data.design.text ?? "#f4f8f0";
      const bgColor = data.design.background ?? "#111713";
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
        title[kind] ?? "Results",
        pad,
        130,
        36,
        width - pad * 2,
        true,
        "left",
        accent,
      );
      text(
        data.event_name,
        pad,
        204,
        Math.min(72, width * 0.056),
        width - pad * 2 - 170,
        true,
      );
      text(
        [
          data.round,
          data.group,
          data.match ? `Match ${data.match}` : null,
          data.date,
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
      const table = width - 2 * pad;
      const top = 326;
      const rowHeight = Math.floor((height - top - 118) / (pageSize + 1));
      const rankX = pad + 20,
        teamX = pad + table * 0.11;
      const logoSize = Math.min(rowHeight - 10, 42);
      const teamW =
        table *
          (kind === "slots" ? 0.51 : kind === "qualification" ? 0.44 : 0.39) -
        logoSize -
        24;
      const headings =
        kind === "slots"
          ? ["Group"]
          : kind === "qualification"
            ? ["Total", "Status"]
            : ["Booyah", "Place Pts", "Kill Pts", "Total"];
      const offsets =
        kind === "slots"
          ? [0.97]
          : kind === "qualification"
            ? [0.72, 0.97]
            : [0.62, 0.735, 0.85, 0.97];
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
        "Team",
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
          table * 0.18,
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
          String(row.rank),
          rankX,
          y + rowHeight * 0.7,
          26,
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
          row.team_name,
          teamX + logoSize + 10,
          y + rowHeight * 0.7,
          26,
          teamW,
          true,
        );
        const values =
          kind === "slots"
            ? [row.context ?? ""]
            : kind === "qualification"
              ? [row.total_points, row.qualified ? "Qualified" : "Eliminated"]
              : [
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
            25,
            kind === "slots" ? table * 0.36 : table * 0.14,
            i === values.length - 1,
            "right",
          ),
        );
      });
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
      setReady(true);
    })().catch(() => {
      if (!aborted) setError("Poster rendering failed.");
    });
    return () => {
      aborted = true;
    };
  }, [accent, current, data, kind, orientation, pageCount, pageSize]);

  function download() {
    canvas.current?.toBlob((blob) => {
      if (!blob) {
        setError("PNG generation failed.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ff-points-${kind}-${current + 1}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }, "image/png");
  }
  return (
    <section className="panel grid gap-4">
      <div className="flex flex-wrap items-end gap-4">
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
        <button
          className="action disabled:opacity-50"
          onClick={download}
          disabled={!ready || !data.rows.length}
        >
          Download PNG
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
