// Imports talent level-up costs and talent-material info (domain, weekdays) from the
// Resin Planner's data (talents.js, written from gi.yatta.moe), plus the material icons.
// Writes data/talent-mats.json and assets/mat/*.png. Only released characters gcsim knows are kept.
// Run:  node tools/build-mats.mjs "<Resin Planner folder>"
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { GAME } from '../js/game-data.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] || path.join(root, '..', 'Genshin Impact');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(src, 'data/talents.js'), 'utf8'), ctx);
const T = ctx.window.GI_TALENTS;

const goodKeys = new Set(Object.values(GAME.chars).map((c) => c.good).filter(Boolean));
const chars = {};
for (const [k, v] of Object.entries(T.chars)) if (goodKeys.has(k)) chars[k] = v;
const used = new Set();
Object.values(chars).forEach((c) => Object.values(c).forEach((lv) => Object.values(lv).forEach((cost) => Object.keys(cost).forEach((m) => used.add(m)))));
const mats = {};
[...used].sort().forEach((m) => { if (T.mats[m]) mats[m] = T.mats[m]; });

fs.mkdirSync(path.join(root, 'data'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/talent-mats.json'), JSON.stringify({ updated: T.updated, source: 'gi.yatta.moe', chars, mats }));
fs.mkdirSync(path.join(root, 'assets/mat'), { recursive: true });
let n = 0;
for (const m of Object.keys(mats)) {
  const from = path.join(src, 'assets/icons/mat', m + '.png');
  if (fs.existsSync(from)) { fs.copyFileSync(from, path.join(root, 'assets/mat', m + '.png')); n++; }
}
console.log(`${Object.keys(chars).length} characters, ${Object.keys(mats).length} materials, ${n} icons`);
