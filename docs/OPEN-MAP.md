# Open map trial (draft)

A trial of the map without Mapbox. Same data, layers and panels; a different
drawing library and background.

| Part | Before | Here | Licence |
| --- | --- | --- | --- |
| Drawing library | Mapbox GL JS | MapLibre GL JS | BSD 3-Clause |
| Background data | Mapbox styles, fetched with an account key | OpenStreetMap, packaged by Protomaps, saved in `public/basemap/` | ODbL, credit OpenStreetMap |
| Map lettering | DIN, from Mapbox | Noto Sans, saved in `public/basemap/fonts/` | SIL Open Font License |

The background is a dated copy (27 December 2026). The browser asks no outside
company for map data, and no key is needed.

## How much detail is saved

- The whole world to zoom 4, Australia to zoom 9.
- Zoom 10 to 13 only within about 5 km of a site. Elsewhere the map stretches
  the zoom 9 picture, so small streets are missing.
- A site added to the tracker after the copy was made has no close detail until
  the copy is refreshed.
- Buildings, parks and points of interest are left out.

## Refreshing the background

    pip install pmtiles shapely
    go install github.com/protomaps/go-pmtiles@latest
    python3 scripts/basemap/build-tiles.py 20261227 "$(go env GOPATH)/bin/go-pmtiles"

Colours and line widths are in `src/app/components/basemap.ts`.

## Checking for missing detail

    node scripts/basemap/check-detail.mjs

This compares the sites on the live map with the saved background and lists any
site with no street detail, or where it stops within about 2 km. GitHub runs it
every Monday morning once this is on `main`, and after each refresh. A failed
"Map street detail" run means a site needs a refresh, or that the check could
not reach the site list. The run's summary says which.

## Why small files

Cloudflare's static file hosting did not return part of a file when we asked
(28 December 2026) and limits each file to 25 MiB, so the usual single map file
would not work there. Small tiles need no other hosting. The limit is 20,000
files on the free plan; this uses about 6,600.

## What is still not open

The site runs on Cloudflare, the tracker is in Notion, and the analysis and
build work use Anthropic's Claude.
