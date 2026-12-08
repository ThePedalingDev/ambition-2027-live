# Markus's 2027 Ambition

A small mobile-first planner for a cycling trip from Midstream to the V&A Waterfront, Cape Town. Three tabs: Map, Ride, Train.

## How to run

Open `index.html` in a browser. No build step, no npm, no server.

Leaflet 1.9.4 loads from unpkg, so the map needs internet access. Ride and Train work without it.

## Files

- `index.html` markup and script order (Leaflet, `data.js`, `app.js`)
- `styles.css` dark theme, bottom tabs on phones, side panel from 900 px
- `app.js` map, flyover, ride pace model, GPX export, train checklists, gauge, share card
- `data.js` route data (do not hand-edit without checking the shape: `stages`, `towns`, `zones`)

## Features

- Map: toggle each stage, caution zones, towns, overnight stops and 14-day plan stops. Esri basemaps (street, imagery, topo). Fit route, focus stage, locate me, scale bar.
- Caution zones are drawn as slices of the stage lines between the nearest points to each zone's start and end.
- Flyover: play or scrub a rider dot along the stage lines in about 60 s. Shows km done and clock time from the Ride pace. The map dims at night. Nothing autoplays.
- Ride: pace sliders, start time, 3-stage or 14-day plan, arrival times, "In the dark" flag for arrivals 19:00 to 05:30. Sleep is added at the end of stage 1 and 2 (and after each day in the 14-day plan).
- Train: countdown, milestones, packing list, "Can I do it?" gauge (longest ride vs biggest stage or day), share card PNG (share sheet if supported, else download).
- All settings and checkboxes save to localStorage under `ambition2027.v1`. If storage is blocked, the app still runs.

## Data limits

- This is a planning sketch. Check before riding.
- The route lines come from a car router. Middle sections may include freeway.
- Caution zones are approximate. Unmarked road is not confirmed safe.
- The 14-day plan distances are approximate. Stop coordinates come from `data.js`.
- Break time is spread across legs by distance. Flyover and ride times are estimates, not forecasts.
- Map tiles are Esri. Attribution: Tiles (c) Esri.
- GPX files are built from the stage lines only, with no timing or elevation.

## For ride time (not built in this preview)

1. Water, food and fuel points, with the longest dry gap per stage.
2. Live wind and weather per stage.
3. Elevation profile.
4. Offline mode, installable on a phone.
5. Strava progress for milestones.
6. Support crew sheet.
7. Live tracking link for family (needs a server and a privacy decision).

## Townships

The Joburg exit goes round via the Cradle side and the Cape Town approach was rerouted, both with known townships blocked. The block list was compiled by hand and is not complete. The long middle section on the N12 and N1 passes near towns that have townships and has not been rerouted. Check with local knowledge before riding.

## Loops tab

Four easier training loops in `rides-data.js`, routed with BRouter around a hand-made township block list. Not ridden or safety checked.
