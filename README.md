# Teyvat DPS Lab

A Genshin Impact team builder and DPS calculator that runs the full [gcsim](https://github.com/genshinsim/gcsim) combat simulator in your browser.

## Your account (start here)

1. **Load your scan.** Export your account with [Irminsul](https://github.com/konkers/irminsul) (Genshin Optimizer / GOOD format) and drop the `.json` on the home page. The site has a step-by-step guide at `#/guide`.
2. **Analyse your account.** The site finds community teams you can field, then simulates each one twice: once with your real builds and once fully built. It also tests them against three enemies. This takes about a minute.
3. **Get your teams.** Teams are ranked by goal: best overall, low investment, Abyss pairs, single target, AoE, easiest to play, and best use of your built characters. Every team explains:
   - who does what (roles, buffs, shred and healing read from the simulation);
   - the reaction it relies on;
   - energy problems;
   - the rotation;
   - which character's upgrades add the most DPS;
   - swaps from your roster.

   A "What I'd build next" card names the team with the biggest gain for your investment. A list shows the teams you're one character away from.

No scan yet? **Try a demo account** on the home page: a made-up 26-character account with a pre-computed analysis (`data/`, regenerate with `node tools/make-demo.mjs`).

The scan stays in your browser (localStorage). Only the simulator runs, and it runs locally.

## Community teams

1. **Pick a character.** See every community team for them from the [KQM gcsim database](https://db.kqm.gg), ranked by DPS, filterable by teammate.
2. **Make it yours.** Open a team and change any member's level, constellation, talents, weapon, refinement, sets, main stats and substat rolls. With a scan loaded, "Use my builds" swaps in your own characters.
3. **Simulate.** It runs hundreds of iterations across your CPU cores (300 runs take about 2 s) and shows:
   - team DPS with spread, compared with the submitted result
   - each member's damage share and DPS by element
   - a hit-by-hit breakdown of one median run (base, DMG bonus, crit, DEF and RES multipliers, reaction)
   - the rotation timeline, damage per source, and energy or failed-action warnings
   - pin-and-compare between builds, and the generated gcsim config, which you can edit as raw text

No server or account is needed. Builds never leave the device.

## Run it

It needs a plain HTTP server, because `file://` can't load WebAssembly or workers:

```powershell
python -m http.server 8790 --directory "C:\Users\devp\OneDrive\Documents\Genshin DPS Calc"
```

Then open http://localhost:8790. Any static host works too (GitHub Pages, Netlify, Cloudflare Pages). Serve `.wasm` as `application/wasm` and enable gzip or brotli, which shrinks the 45 MB engine to about 10 MB.

## Layout

| Path | What |
| --- | --- |
| `index.html`, `css/app.css` | Shell and styles (dark and light) |
| `js/app.js` | Router, home page, character team list, about page |
| `js/scan.js` | Reads a GOOD scan into a roster (builds, investment score) |
| `js/advisor.js` | Account analysis: finds candidate teams, simulates them, works out roles, reactions, buffs, energy and upgrade gains |
| `js/account.js` | My account page: roster, rankings by goal, team explanations |
| `js/guide.js` | Irminsul guide |
| `js/lab.js` | Team lab: editor, run, results tabs |
| `js/build.js` | Parses a gcsim config into an editable model and writes it back (only edited lines change) |
| `js/engine.js`, `engine/worker.js` | Worker pool around `engine/gcsim.wasm` |
| `js/db.js` | KQM database API client |
| `js/game-data.js` | Names, elements, weapon types, icons (generated) |
| `tools/build-mats.mjs` | Copies talent-material costs (`data/talent-mats.json`, from gi.yatta.moe) and material icons (`assets/mat/`) from the Resin Planner |
| `tools/stamp.js` | Writes the cache-busting import map into `index.html`; run it before every commit |
| `tools/build-data.js` | Regenerates `game-data.js` and icons from a gcsim checkout |

## Updating gcsim

```powershell
cd <gcsim>\cmd\wasm
$env:GOOS="js"; $env:GOARCH="wasm"; go build -trimpath -o main.wasm .
```

Copy `main.wasm` to `engine/gcsim.wasm` and `$(go env GOROOT)/lib/wasm/wasm_exec.js` to `engine/`. Put the commit hash in `engine/GCSIM_VERSION.txt`, then run `node tools/build-data.js <gcsim> <icons>` for new characters.

## Licence

AGPL-3.0, because it bundles gcsim, which is AGPL-3.0 since 2026-09-19. Anyone who uses the site must be able to get its complete source, which is this repository: https://github.com/devpandya2104/teyvat-dps-lab. Live site: https://devpandya2104.github.io/teyvat-dps-lab/

Genshin Impact names and art belong to HoYoverse. This is an unofficial fan tool. Team configs belong to their submitters on the KQM database.
