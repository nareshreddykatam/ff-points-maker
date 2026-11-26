"use client";

import { useRef, useState } from "react";

export type Entry = {
  id: string;
  name: string;
  selected: boolean;
  placement: number | null;
  kills: number | null;
};

export function MatchEditor({
  roster,
  points,
  multiplier,
  screenshot,
  action,
}: {
  roster: Entry[];
  points: number[];
  multiplier: number;
  screenshot: string | null;
  action: (form: FormData) => Promise<void>;
}) {
  const [rows, setRows] = useState(roster);
  const [zoom, setZoom] = useState(100);
  const preview = useRef<HTMLDivElement>(null);
  const selectedPlaces = rows
    .filter((row) => row.selected && row.placement !== null)
    .map((row) => row.placement);
  const duplicate = new Set(selectedPlaces).size !== selectedPlaces.length;
  const update = (id: string, value: Partial<Entry>) =>
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...value } : row)),
    );
  return (
    <form
      action={action}
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      <section className="panel min-w-0">
        <h2 className="mb-4 text-xl font-bold">Match screenshot</h2>
        <div
          ref={preview}
          className="max-h-[32rem] overflow-auto rounded bg-black fullscreen:max-h-none"
        >
          {/* Signed URLs expire and are generated only after the event read check. */}
          {screenshot ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={screenshot}
              alt="Uploaded match-end results"
              className="max-w-none"
              style={{ width: `${zoom}%` }}
            />
          ) : (
            <p className="grid min-h-52 place-items-center p-4 text-zinc-400">
              Upload the match-end screenshot.
            </p>
          )}
        </div>
        {screenshot && (
          <div className="my-3 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2">
              Zoom
              <input
                type="range"
                min={100}
                max={250}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="min-h-11 cursor-pointer underline"
              onClick={() =>
                void preview.current?.requestFullscreen().catch(() => undefined)
              }
            >
              Fullscreen
            </button>
          </div>
        )}
        <label className="mt-4">
          Upload or replace screenshot
          <input
            type="file"
            name="screenshot"
            accept="image/png,image/jpeg,image/webp"
          />
        </label>
        <p className="mt-2 text-sm text-zinc-400">
          PNG, JPEG or WebP, up to 10 MB.
        </p>
      </section>
      <section className="panel min-w-0 space-y-4">
        <h2 className="text-xl font-bold">Result entry</h2>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {["In match", "Team", "Place", "Kills", "Total"].map((x) => (
                    <th scope="col" key={x} className="whitespace-nowrap p-2">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const placementPoints =
                    row.placement === null
                      ? 0
                      : (points[row.placement - 1] ?? 0);
                  const kills = (row.kills ?? 0) * multiplier;
                  return (
                    <tr key={row.id} className="border-t border-zinc-800">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          name="team"
                          value={row.id}
                          aria-label={`Include ${row.name}`}
                          checked={row.selected}
                          onChange={(e) =>
                            update(row.id, { selected: e.target.checked })
                          }
                        />
                      </td>
                      <th scope="row" className="p-2">
                        {row.name}
                        {row.placement === 1 && row.selected && (
                          <span className="block text-xs text-lime-300">
                            Booyah
                          </span>
                        )}
                      </th>
                      <td className="p-2">
                        <select
                          disabled={!row.selected}
                          aria-label={`${row.name} placement`}
                          name={`placement-${row.id}`}
                          value={row.placement ?? ""}
                          onChange={(e) =>
                            update(row.id, {
                              placement: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                        >
                          <option value="">—</option>
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i} value={i + 1}>
                              {i + 1}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <input
                          disabled={!row.selected}
                          className="w-20"
                          aria-label={`${row.name} kills`}
                          name={`kills-${row.id}`}
                          type="number"
                          min={0}
                          step={1}
                          value={row.kills ?? ""}
                          onChange={(e) =>
                            update(row.id, {
                              kills: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                        />
                      </td>
                      <td className="p-2 font-mono">
                        {row.selected
                          ? Number((placementPoints + kills).toFixed(4))
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Add a team to enter results.</p>
        )}
        {duplicate && (
          <p role="alert" className="text-amber-200">
            Each placement must be unique.
          </p>
        )}
        {rows.length > 0 && (
          <div className="flex flex-wrap gap-4">
            <button
              name="status"
              value="draft"
              disabled={duplicate}
              className="min-h-11 cursor-pointer rounded border border-zinc-600 px-4 font-bold disabled:opacity-50"
            >
              Save draft
            </button>
            <button
              name="status"
              value="submit"
              disabled={duplicate}
              className="action disabled:opacity-50"
            >
              Submit result
            </button>
          </div>
        )}
      </section>
    </form>
  );
}
