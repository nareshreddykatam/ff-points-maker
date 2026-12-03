"use client";

import { useState } from "react";
import {
  PosterRenderError,
  renderPoster,
  type PosterRow,
  type RenderOptions,
} from "@/lib/posters/render-poster";

/* eslint-disable @next/next/no-img-element -- browser-generated local canvas output */

const mapping: RenderOptions = {
  rows: 12,
  top: 0.2,
  bottom: 0.92,
  columns: [
    { key: "rank", x: 0.025, width: 0.1, align: "center" },
    { key: "team", x: 0.15, width: 0.46, align: "left" },
    { key: "kills", x: 0.64, width: 0.14, align: "center" },
    { key: "points", x: 0.82, width: 0.15, align: "right" },
  ],
  fontFamily: "system-ui",
  color: "#f2f4f8",
};

async function templateImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.fillStyle = "#0f1115";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#181b22";
  context.fillRect(30, 40, 1140, 900);
  context.fillStyle = "#ff7a1a";
  context.font = "700 42px system-ui";
  context.fillText("SYNTHETIC REVIEW TEMPLATE", 40, 120);
  context.fillText(
    "RANK       TEAM                                KILLS       POINTS",
    40,
    175,
  );
  context.strokeStyle = "#434a56";
  context.lineWidth = 2;
  for (let i = 0; i <= 12; i++) {
    const y = 200 + (720 / 12) * i;
    context.beginPath();
    context.moveTo(30, y);
    context.lineTo(1170, y);
    context.stroke();
  }
  for (const x of [150, 740, 930]) {
    context.beginPath();
    context.moveTo(x, 200);
    context.lineTo(x, 920);
    context.stroke();
  }
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not create the synthetic template.")),
      "image/png",
    ),
  );
}

function rowsFor(kind: "overall" | "match"): PosterRow[] {
  return Array.from({ length: 12 }, (_, index) => ({
    rank: index + 1,
    team: `Fixture Team ${String(index + 1).padStart(2, "0")}`,
    kills: kind === "overall" ? 24 - index : 6 + index,
    points: kind === "overall" ? 45 - index * 2 : 18 - index,
  }));
}

export function LocalPosterSandbox() {
  const [kind, setKind] = useState<"overall" | "match">("overall");
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState("");

  async function run(mode: "full" | "capacity" | "overflow" | "mapping") {
    setStatus("");
    try {
      const image = await templateImage();
      const data = rowsFor(kind);
      const testMapping =
        mode === "capacity"
          ? { ...mapping, rows: 11 }
          : mode === "mapping"
            ? {
                ...mapping,
                columns: mapping.columns.map((column, index) =>
                  index === 1 ? { ...column, x: 0.1 } : column,
                ),
              }
            : mapping;
      if (mode === "overflow")
        data[0].team = "Extremely long fixture team name ".repeat(14);
      const output = await renderPoster(image, testMapping, data);
      const bitmap = await createImageBitmap(output);
      const dimensions = `${bitmap.width} × ${bitmap.height}`;
      bitmap.close();
      if (output.type !== "image/png" || dimensions !== "1200 × 1000")
        throw new Error("The generated image failed PNG integrity checks.");
      if (preview) URL.revokeObjectURL(preview);
      const url = URL.createObjectURL(output);
      setPreview(url);
      setStatus(
        `Sample rendered and verified as a ${dimensions} PNG. This synthetic sample is browser-local, not a Ready organiser template.`,
      );
    } catch (error) {
      const code =
        error instanceof PosterRenderError ? error.code : "RENDER_FAILED";
      const expected =
        mode === "capacity"
          ? code === "INSUFFICIENT_ROWS"
          : mode === "overflow"
            ? code === "TEXT_OVERFLOW"
            : mode === "mapping"
              ? code === "INVALID_MAPPING"
              : false;
      setStatus(
        `${expected ? "Expected rejection" : "Sample failed"} · ${code} · ${error instanceof Error ? error.message : "Poster render failed."}`,
      );
    }
  }

  return (
    <section
      className="panel space-y-3"
      aria-label="Local synthetic poster tests"
    >
      <h2 className="text-lg font-bold">Synthetic poster checks</h2>
      <p className="text-sm text-slate-400">
        Development fixture only · no organiser template is persisted.
      </p>
      <label>
        Poster example
        <select
          value={kind}
          onChange={(event) =>
            setKind(event.target.value as "overall" | "match")
          }
        >
          <option value="overall">Overall standings</option>
          <option value="match">Match points</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className="action"
          type="button"
          onClick={() => void run("full")}
        >
          Generate 12-row PNG
        </button>
        <button
          className="secondary"
          type="button"
          onClick={() => void run("capacity")}
        >
          Test insufficient rows
        </button>
        <button
          className="secondary"
          type="button"
          onClick={() => void run("overflow")}
        >
          Test long team name
        </button>
        <button
          className="secondary"
          type="button"
          onClick={() => void run("mapping")}
        >
          Test invalid mapping
        </button>
      </div>
      {status && (
        <p
          role="status"
          className="rounded-lg border border-[var(--ff-border)] p-3"
        >
          {status}
        </p>
      )}
      {preview && (
        <div className="space-y-2">
          <img
            src={preview}
            alt={`${kind} synthetic poster preview`}
            className="max-h-96 w-full rounded-lg object-contain"
          />
          <a
            className="secondary"
            download={`synthetic-${kind}.png`}
            href={preview}
          >
            Download synthetic PNG
          </a>
        </div>
      )}
    </section>
  );
}
