"use client";

import { repeatFirstTableRow } from "@/lib/posters/repeat-table-row";
import { useMemo, useRef, useState } from "react";
import {
  posterFields,
  validatePosterMappingV2,
  type PosterFieldV2,
  type PosterMappingV2,
} from "@/lib/posters/mapping-v2";
import { renderPosterV2 } from "@/lib/posters/mapping-v2";

type Point = { x: number; y: number };
function parseInitial(value: unknown): PosterMappingV2 {
  if (value && typeof value === "object" && "schemaVersion" in value)
    return value as PosterMappingV2;
  return {
    schemaVersion: 2,
    layout: "table",
    capacity: 12,
    text: [],
    images: [],
  };
}

export function TemplateMappingEditor({
  imageUrl,
  initialMapping,
}: {
  imageUrl?: string;
  initialMapping?: unknown;
}) {
  const [mapping, setMapping] = useState(parseInitial(initialMapping));
  const [field, setField] = useState<PosterFieldV2>("team_name");
  const [source, setSource] = useState<"row" | "event">("row");
  const [rowSpacing, setRowSpacing] = useState("");
  const [repeatError, setRepeatError] = useState("");
  const [rowIndex, setRowIndex] = useState(0);
  const [color, setColor] = useState("#ffffff");
  const [sampleUrl, setSampleUrl] = useState("");
  const [sampleStatus, setSampleStatus] = useState("");
  const [sampledJson, setSampledJson] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [start, setStart] = useState<Point | null>(null);
  const [draft, setDraft] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const surface = useRef<SVGSVGElement>(null);
  const json = useMemo(() => JSON.stringify(mapping), [mapping]);
  const error = validatePosterMappingV2(mapping);
  async function renderSample() {
    if (!imageUrl || error) return;
    setSampleStatus("Rendering sample…");
    const rows = Array.from({ length: mapping.capacity ?? 12 }, (_, index) => ({
      rank: index + 1,
      team_id: `sample-${index + 1}`,
      team_name: `SAMPLE TEAM ${String(index + 1).padStart(2, "0")}`,
      context: "QA ONLY",
      booyahs: index % 3,
      placement_points: 12 - index,
      raw_kills: index,
      kill_points: index * 2,
      total_points: 30 - index,
      matches_played: index % 7,
      slot_number: index + 1,
      player_name: `SAMPLE PLAYER ${index + 1}`,
      player_kills: index,
      match_points: 12 - index,
      qualification_status: "SAMPLE",
    }));
    try {
      const blob = await renderPosterV2(imageUrl, mapping, {
        event_name: "SYNTHETIC QA · NOT OFFICIAL",
        date: "SAMPLE DATE",
        round: "SAMPLE ROUND",
        group: "SAMPLE GROUP",
        version: 1,
        design: {},
        logos: {},
        rows,
      });
      if (sampleUrl) URL.revokeObjectURL(sampleUrl);
      setSampleUrl(URL.createObjectURL(blob));
      setSampledJson(json);
      setReviewed(false);
      setSampleStatus(
        "Sample PNG rendered successfully. Fit check only; this does not approve the field meanings or mark the template Ready.",
      );
    } catch (reason) {
      setSampleStatus(
        reason instanceof Error
          ? `Sample rejected · ${reason.message}`
          : "Sample rendering failed.",
      );
    }
  }
  function point(event: React.PointerEvent<SVGSVGElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  }
  function down(event: React.PointerEvent<SVGSVGElement>) {
    if (!imageUrl) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    setStart(p);
    setDraft({ x: p.x, y: p.y, width: 0, height: 0 });
  }
  function move(event: React.PointerEvent<SVGSVGElement>) {
    if (!start) return;
    const p = point(event);
    setDraft({
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      width: Math.abs(p.x - start.x),
      height: Math.abs(p.y - start.y),
    });
  }
  function up() {
    if (!start || !draft || draft.width < 0.008 || draft.height < 0.006) {
      setStart(null);
      setDraft(null);
      return;
    }
    const placement = {
      ...draft,
      field,
      source,
      rowIndex: source === "row" ? rowIndex : undefined,
      required: true,
      fontSize: 32,
      minFontSize: 12,
      color,
      fontFamily: "system-ui",
      align: "center" as const,
      verticalAlign: "middle" as const,
    };
    setMapping((current) => ({
      ...current,
      text: [...current.text, placement],
    }));
    setStart(null);
    setDraft(null);
  }
  return (
    <section
      className="sm:col-span-2 xl:col-span-3 space-y-3 rounded-lg border border-slate-700 p-3"
      aria-label="Visual mapping editor"
    >
      <h3 className="font-semibold">Visual mapping · Super Admin</h3>
      <p className="text-xs text-slate-400">
        Choose a field, then drag over its blank area. Row indices begin at 0.
        Text placements are saved as image fractions. Empty source fields are
        rejected during rendering.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label>
          Layout
          <select
            value={mapping.layout}
            onChange={(e) =>
              setMapping((m) => ({
                ...m,
                layout: e.target.value as PosterMappingV2["layout"],
              }))
            }
          >
            <option value="table">Table</option>
            <option value="podium_table">Podium + table</option>
            <option value="slot_list">Slot list</option>
            <option value="certificate">Certificate</option>
          </select>
        </label>
        <label>
          Capacity
          <input
            type="number"
            min={1}
            max={100}
            value={mapping.capacity ?? 12}
            onChange={(e) =>
              setMapping((m) => ({ ...m, capacity: Number(e.target.value) }))
            }
          />
        </label>
        <label>
          Field
          <select
            value={field}
            onChange={(e) => setField(e.target.value as PosterFieldV2)}
          >
            {posterFields.map((item) => (
              <option key={item} value={item}>
                {item === "matches_played" ? "Matches Played (MP)" : item}
              </option>
            ))}
          </select>
        </label>
        <label>
          Source
          <select
            value={source}
            onChange={(e) => {
              const next = e.target.value as "row" | "event";
              setSource(next);
            }}
          >
            {["row", "event"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        {source === "row" && (
          <label>
            Source row (zero based)
            <input
              type="number"
              min={0}
              max={(mapping.capacity ?? 12) - 1}
              value={rowIndex}
              onChange={(e) => setRowIndex(Number(e.target.value))}
            />
          </label>
        )}
        <label>
          Text colour
          <input
            type="color"
            className="h-10"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
      </div>
      {imageUrl &&
        (mapping.layout === "table" || mapping.layout === "slot_list") && (
          <div className="flex flex-wrap items-end gap-3">
            <label>
              Row spacing (% of image height)
              <input
                type="number"
                value={rowSpacing}
                min="0.01"
                max="100"
                step="any"
                onChange={(event) => setRowSpacing(event.target.value)}
              />
            </label>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                try {
                  const next = repeatFirstTableRow(
                    mapping,
                    Number(rowSpacing) / 100,
                  );
                  const issue = validatePosterMappingV2(next);
                  if (issue) throw new Error(issue);
                  setMapping(next);
                  setRepeatError("");
                } catch (error) {
                  setRepeatError(
                    error instanceof Error
                      ? error.message
                      : "Could not repeat rows.",
                  );
                }
              }}
            >
              Repeat first row
            </button>
            {repeatError && <p role="alert">{repeatError}</p>}
          </div>
        )}
      {imageUrl ? (
        <div className="max-h-[65vh] overflow-auto rounded border border-slate-700 bg-black">
          <div className="relative mx-auto w-fit max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- private signed source must match the pixel-accurate SVG overlay */}
            <img
              src={imageUrl}
              alt="Private poster source template"
              className="block max-h-[65vh] max-w-full object-contain"
            />
            <svg
              ref={surface}
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
            >
              {mapping.text.map((item, index) => (
                <g key={index}>
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.width}
                    height={item.height}
                    fill="rgba(34,197,94,.2)"
                    stroke="#4ade80"
                    strokeWidth=".0015"
                  />
                  <text
                    x={item.x + 0.002}
                    y={item.y + 0.012}
                    fill="white"
                    fontSize=".009"
                  >
                    {item.field}
                    {item.source === "row" ? ` #${item.rowIndex! + 1}` : ""}
                  </text>
                </g>
              ))}
              {draft && (
                <rect
                  x={draft.x}
                  y={draft.y}
                  width={draft.width}
                  height={draft.height}
                  fill="rgba(59,130,246,.25)"
                  stroke="#60a5fa"
                  strokeWidth=".0015"
                />
              )}
            </svg>
          </div>
        </div>
      ) : (
        <p className="rounded border border-amber-700 p-3 text-sm">
          Upload the private source template image and save it first; reopen
          this editor to map its regions.
        </p>
      )}
      {mapping.text.length > 0 && (
        <div className="max-h-40 overflow-auto rounded border border-slate-700 p-2">
          <ul className="grid gap-1 text-xs sm:grid-cols-2">
            {mapping.text.map((item, index) => (
              <li
                key={index}
                className="flex items-center justify-between gap-2"
              >
                {item.field}
                {item.source === "row" ? ` · row ${item.rowIndex! + 1}` : ""}
                <button
                  type="button"
                  className="underline"
                  onClick={() =>
                    setMapping((current) => ({
                      ...current,
                      text: current.text.filter((_, i) => i !== index),
                    }))
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <input
        type="hidden"
        name="mapping_json"
        value={mapping.text.length ? json : ""}
      />
      <input
        type="hidden"
        name="sample_rendered"
        value={sampledJson === json ? json : ""}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="mapping_reviewed"
          checked={reviewed}
          onChange={(event) => setReviewed(event.target.checked)}
          disabled={sampledJson !== json || Boolean(error)}
        />
        I reviewed the mapped field meanings against the source template.
      </label>
      {error && (
        <p className="text-sm text-amber-300">Mapping incomplete · {error}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="secondary"
          disabled={!imageUrl || Boolean(error)}
          onClick={() => void renderSample()}
        >
          Render synthetic sample
        </button>
        <span role="status" className="text-sm text-slate-300">
          {sampleStatus}
        </span>
      </div>
      {sampleUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- local sample blob is browser-generated */}
          <img
            src={sampleUrl}
            alt="Synthetic mapping fit check; not an official result"
            className="max-h-96 max-w-full rounded border border-slate-700 object-contain"
          />
          <a
            className="secondary"
            href={sampleUrl}
            download="template-sample.png"
          >
            Download sample PNG
          </a>
        </>
      )}
    </section>
  );
}
