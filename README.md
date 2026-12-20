# The Dawn Courier — 1918 Mail Flight

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank on make.fun](https://make.fun/badge/best-flight-game-20261219-1200/eager-otter-56/the-dawn-courier/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward on make.fun](https://make.fun/badge/best-flight-game-20261219-1200/eager-otter-56/the-dawn-courier/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

Eight sacks of mail, one canvas-and-wire biplane, and a mail train to beat:
land at Port Aube before the 06:39 departure or the sacks go at local rate.
Fly the dawn postal round around the Port Aube archipelago: thread eight
golden mail rings in order — over the harbour town, past the lighthouse,
around five islands — then bring her home and land eastbound on the
harbour runway, gentle and centred, for the big bonus.

A complete flight game in plain static files: a software-3D canvas
renderer (projected polygons, no libraries, no network), an inertial
flight model with stall, ground effect, wind, fuel and landing judgement,
chase and cockpit views with lit brass gauges, a full HUD (altitude /
speed / heading tapes, compass, artificial horizon, route chart and a
flight-log ledger), and WebAudio rotary-engine sound tied to RPM.

## How to play

Press **Enter** to fly. Follow the gold banner and bearing arrow to each
ring — dead centre pays best — then land at Port Aube. Mind the stall
below ~42 kt, watch the fuel gauge, and remember the wind is from the
north-west when you line up on runway 09.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Pitch (climb / descend) |
| ← → / A D | Bank and turn |
| Shift / Ctrl | Throttle up / down |
| Space | Flaps & air brake (wheel brake on the ground) |
| C | Chase / cockpit view |
| G | Go around (on final approach) |
| 1 / 2 | Result screen: repair canvas (−6 min) / fly torn |
| P | Pause |
| M | Sound on / off |
| H | Help |
| R | Restart the round |
| Enter | Start / fly again |

## Features

- **Two views**: a big detailed biplane in chase view (two linen wings,
  struts and rigging wires, spinning prop blur, pilot's scarf, mail
  sacks) and a wood-and-brass cockpit with glowing altimeter, airspeed,
  compass, horizon ball, fuel and RPM gauges.
- **A living archipelago at dawn**: sun glitter on the sea, islands with
  elevation shading, patchwork fields with hedgerows, a river, a harbour
  town with lit windows and a church spire, a sweeping lighthouse beam,
  sailing boats, drifting clouds with ground shadows, wheeling birds,
  a rival mail biplane circling the next ring, an observation balloon
  over the harbour, and parachute mail drops on every ring pass.
- **A real flight model**: heavy inertial controls, coordinated turns,
  stall with nose-drop, flap lift, ground-effect cushion, NW wind with
  gusts, fuel burn, and graded touchdown judgement (descent rate,
  attitude, centreline) recorded in a delivery ledger.
- **Three economies that bite**: the 06:39 mail-train deadline (a draining
  countdown bar; late mail pays local rate), component damage — canvas,
  engine, gear and rigging torn by the rival's wake, ring clips, dive
  buffet and heavy arrivals, with the tear visible on the wing — and the
  turnaround choice after landing: repair the canvas for six minutes of
  train clock, or fly torn for free. On final approach a go-around card
  prices the decision (sink rate, +2 minutes, train margin) before you
  commit with **G**.
- **Screenshot-first HUD**: huge ALT / SPD / HDG numerals with scrolling
  tapes, compass strip, next-ring banner with distance and bearing arrow,
  a mail-route mission list with checkmarks, a systems panel (throttle,
  RPM, fuel, gear/flaps, damage bars), route-chart minimap, a readable
  flight-log ledger, a bottom row of round brass gauges (speed,
  attitude, altitude, climb, RPM, fuel), and a route-choice readout
  comparing the direct leg with the via-lighthouse detour and fuel spare.
- **Delivery report**: after landing, a flight-recorder graph of altitude
  and speed, a giant grade stamp with a postmaster title, an itemised
  pay-and-repairs ledger in credits, a component airframe report, an
  incident log, a feats count (x/18), achievements, and the turnaround
  repair-or-fly-torn choice for the next round.
- **Sound**: rotary engine putter tied to RPM, wind rush tied to airspeed,
  ring chimes and touchdown thuds — all synthesised with WebAudio.

## Run it

Serve this directory and open the game, or just open `game/index.html`
in a desktop browser — it plays fully offline.

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.
