# Mockup comparison report

The supplied PDF has 14 pages: 12 application screens and two poster-output examples. The requested 16 application screens are not present in the source PDF; two screens were not invented. Browser captures were made against the approved local fixture at `C:\Users\Naresh Reddy\Downloads\FF Points Maker - UI Review\screenshots\phase2`.

## Responsive capture set

The 12 application-screen set has screenshots at 360, 390, and 430 CSS pixels (36 files). The two poster examples have additional screenshots at 390 and 1280 px (four files). The 12 owner-workspace routes, including one supporting Organisations route, returned HTTP 200 at 360, 390, 430, and 1280 px with no horizontal overflow; the separately protected `/admin` route passed the same four viewport checks.

| PDF page | Approved screen             | Captured route or evidence                           | Capture status                                                 |
| -------- | --------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| 1        | Home                        | `/workspace`                                         | 360 / 390 / 430                                                |
| 2        | Scrim teams and slots       | `/workspace/scrims`                                  | 360 / 390 / 430                                                |
| 3        | Match review                | `/workspace/scrims/[id]`                             | 360 / 390 / 430                                                |
| 4        | Standings                   | `/workspace/scrims/[id]?view=standings`              | 360 / 390 / 430                                                |
| 5        | Poster templates            | `/workspace/templates`                               | 360 / 390 / 430                                                |
| 6        | Template setup              | local poster intake and sandbox                      | Included in template route captures; PNG and JPG intake tested |
| 7        | Poster sample, overall      | `/workspace/posters/[id]?kind=overall`               | 390 / 1280                                                     |
| 8        | Poster sample, match points | `/workspace/posters/[id]?kind=match&group=…&match=1` | 390 / 1280                                                     |
| 9        | Super Admin review          | protected `/admin`                                   | 360 / 390 / 430 using explicit local admin fixture role        |
| 10       | Lobby roster                | `/workspace/scrims/[id]?view=teams`                  | 360 / 390 / 430                                                |
| 11       | Manual entry                | `/workspace/scrims/[id]?match=1`                     | 360 / 390 / 430                                                |
| 12       | Kill correction             | match review and screenshot review section           | 360 / 390 / 430                                                |
| 13       | Tournament setup            | `/workspace/tournaments?create=1`                    | 360 / 390 / 430                                                |
| 14       | More, workspace, staff      | `/workspace/more`                                    | 360 / 390 / 430                                                |

The protected Super Admin route was captured with the fixture's explicit local admin role; workspace routes used the local owner role. The correction capture uses the existing review route; no recognition behavior was changed.

## Poster example artifacts

- `poster-example-overall-390.png` and `poster-example-overall-1280.png`
- `poster-example-match-390.png` and `poster-example-match-1280.png`

These are synthetic local-fixture output for layout verification, not organiser standings. The synthetic template sandbox also saved a browser-generated 12-row PNG and verified its file signature and dimensions.

## Limits of visual comparison

The mockups are raster images rather than source design files. The screenshots provide a responsive side-by-side review basis, but no pixel-difference score is claimed. The protected admin view is omitted, poster template intake remains browser-local, and app routes retain the existing workflow rather than reproducing every static mockup control.
