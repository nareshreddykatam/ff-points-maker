"use client";

import { useEffect, useRef, useState } from "react";
import { detectTable, type DetectResult } from "@/lib/posters/detect-table";

export function LocalTemplateIntake() {
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState<
    "idle" | "Setting up" | "Ready" | "Setup failed"
  >("idle");
  const [note, setNote] = useState(
    "Uploads stay in this browser. Private storage and the review queue are not connected.",
  );
  const [dimensions, setDimensions] = useState("");
  const url = useRef("");
  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  async function inspect(file?: File) {
    if (!file) return;
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setStatus("Setup failed");
      setNote("Choose a PNG or JPG up to 5 MB.");
      return;
    }
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(file);
    setPreview(url.current);
    setStatus("Setting up");
    try {
      const image = new Image();
      image.src = url.current;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 24_000_000) {
        throw new Error(
          "Image dimensions are too large to inspect safely (maximum 24 megapixels).",
        );
      }
      setDimensions(`${image.naturalWidth} × ${image.naturalHeight}`);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1200 / image.naturalWidth);
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Unable to inspect image pixels.");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
      const result: DetectResult = detectTable({
        data: pixels.data,
        width: pixels.width,
        height: pixels.height,
      });
      setStatus("Setting up");
      setNote(
        result.status === "detected"
          ? "Table geometry found. Sample rendering and private review are required before Ready; those services are not connected."
          : `${result.reason} An authorized Super Admin review is required; the private review queue is not connected.`,
      );
    } catch (error) {
      setStatus("Setup failed");
      setNote(
        error instanceof Error
          ? error.message
          : "The image could not be inspected.",
      );
    }
  }
  return (
    <section className="panel space-y-3" aria-label="Upload poster template">
      <h2 className="text-xl font-bold">Upload a poster template</h2>
      <p className="text-sm text-slate-400">
        Upload a PNG or JPG. No design or mapping controls are shown here.
      </p>
      <label>
        Template image
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={(event) => {
            void inspect(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {status !== "idle" && (
        <p
          role="status"
          className="rounded-lg border border-[var(--ff-border)] p-3"
        >
          <strong>{status}</strong>
          {dimensions && ` · ${dimensions}`}
          <br />
          {note}
        </p>
      )}
      {preview && (
        <>
          {/* Local blob preview is not an externally hosted image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Local poster template preview"
            className="max-h-80 max-w-full rounded-lg object-contain"
          />
        </>
      )}
      <p className="text-xs text-slate-400">
        Local preview only. The image has not been uploaded or persisted.
      </p>
    </section>
  );
}
