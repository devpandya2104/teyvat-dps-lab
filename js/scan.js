/* The user's account scan (GOOD format from Irminsul, Genshin Optimizer, Inventory Kamera…).
 * Kept only in this browser. Turns the raw export into a roster keyed by gcsim character key. */
import { GAME } from './game-data.js';
import { store } from './ui.js';
import { SUB_UNIT, SUB_ORDER, MAIN_VALUE } from './build.js';

const GOOD_STAT = { hp: 'hp', hp_: 'hp%', atk: 'atk', atk_: 'atk%', def: 'def', def_: 'def%', eleMas: 'em', enerRech_: 'er', critRate_: 'cr', critDMG_: 'cd',
  heal_: 'heal', pyro_dmg_: 'pyro%', hydro_dmg_: 'hydro%', cryo_dmg_: 'cryo%', electro_dmg_: 'electro%', anemo_dmg_: 'anemo%', geo_dmg_: 'geo%', dendro_dmg_: 'dendro%', physical_dmg_: 'phys%' };
const norm = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ascMax = (asc) => [20, 40, 50, 60, 70, 80, 90][Math.min(6, asc || 0)];
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

/* Artifact main stat at a given rarity and level. Values at +0 and max; in-game growth is close to linear. */
const MAIN_RANGE = {
  5: { max: 20, hp: [717, 4780], atk: [47, 311], pct: [0.07, 0.466], 'def%': [0.087, 0.583], 'phys%': [0.087, 0.583], em: [28, 186.5], er: [0.078, 0.518], cr: [0.047, 0.311], cd: [0.093, 0.622], heal: [0.054, 0.359] },
  4: { max: 16, hp: [645, 3571], atk: [42, 232], pct: [0.063, 0.348], 'def%': [0.079, 0.435], 'phys%': [0.079, 0.435], em: [25.2, 139.3], er: [0.07, 0.387], cr: [0.042, 0.232], cd: [0.084, 0.464], heal: [0.048, 0.268] },
  3: { max: 12, hp: [430, 1893], atk: [28, 123], pct: [0.052, 0.231], 'def%': [0.066, 0.288], 'phys%': [0.066, 0.288], em: [21, 92.3], er: [0.058, 0.256], cr: [0.035, 0.154], cd: [0.07, 0.308], heal: [0.04, 0.178] },
};
export function mainValue(key, rarity, level) {
  const t = MAIN_RANGE[Math.max(3, Math.min(5, rarity || 5))];
  const r = t[key] || t.pct;
  const f = Math.min(1, (level || 0) / t.max);
  return r[0] + (r[1] - r[0]) * f;
}

// ---------- GOOD key -> gcsim key ----------
const TRAVELER_EL = { anemo: 1, geo: 1, electro: 1, dendro: 1, hydro: 1, pyro: 1, cryo: 1 };
function charKeyOf(goodKey) {
  const k = norm(goodKey);
  if (GAME.chars[k]) return k;
  const m = /^traveler([a-z]+?)(f|m)?$/.exec(k);
  if (m && TRAVELER_EL[m[1]]) return (m[2] === 'f' ? 'lumine' : 'aether') + m[1];
  return null;
}

/* Parse and check an export. Throws with a readable message. */
export function parseScan(text) {
  let g;
  try { g = JSON.parse(text); } catch (e) { throw new Error("That isn't valid JSON. Export again from Irminsul with the Genshin Optimizer (GOOD) option."); }
  if (!g || typeof g !== 'object') throw new Error('The file is empty.');
  if (g.format && g.format !== 'GOOD') throw new Error(`This is a "${g.format}" export, not GOOD. In Irminsul use the Genshin Optimizer export.`);
  if (!Array.isArray(g.characters) || !g.characters.length) throw new Error('No characters found. In Irminsul, make sure the Characters checkmark is green before exporting, and that characters are included in the export settings.');
  return {
    source: g.source || 'Unknown', version: g.version || 0, loadedAt: Date.now(),
    characters: g.characters, weapons: g.weapons || [], artifacts: (g.artifacts || []).filter((a) => a.location),
    materials: g.materials && typeof g.materials === 'object' ? g.materials : null,
    totals: { weapons: (g.weapons || []).length, artifacts: (g.artifacts || []).length },
  };
}

export function saveScan(scan) {
  store.set('scan', scan);
  if (!store.get('scan', null)) throw new Error('Your browser refused to store the scan (storage full or private mode).');
  store.set('analysis', null);
}
export const loadScan = () => store.get('scan', null);

/* The made-up demo account (data/demo-account.json). Ships with a pre-computed
 * analysis when data/demo-analysis.json exists, so the demo opens instantly. */
export async function loadDemo() {
  const r = await fetch('data/demo-account.json');
  if (!r.ok) throw new Error("Couldn't load the demo account. Check your connection and try again.");
  const scan = parseScan(await r.text());
  scan.demo = true;
  saveScan(scan);
  try {
    const a = await fetch('data/demo-analysis.json');
    if (a.ok) { const an = await a.json(); an.scanId = scanId(scan); an.at = Date.now(); store.set('analysis', an); }
  } catch (e) { /* the demo still works, it just analyses live */ }
  return scan;
}
export function clearScan() { store.set('scan', null); store.set('analysis', null); store.set('good', null); }

/* A short fingerprint so cached analyses are thrown away when the scan changes. */
export function scanId(scan) {
  const s = scan.characters.map((c) => `${c.key}${c.level}${c.constellation}${c.talent && c.talent.auto}${c.talent && c.talent.skill}${c.talent && c.talent.burst}`).join('|') + scan.artifacts.length + scan.weapons.length;
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---------- roster ----------
/* One entry per owned gcsim character: build details + an investment score (0–100). */
export function buildRoster(scan) {
  const roster = {};
  const byLoc = (list) => { const m = {}; list.forEach((x) => { if (x.location) (m[x.location] = m[x.location] || []).push(x); }); return m; };
  const wByLoc = byLoc(scan.weapons); const aByLoc = byLoc(scan.artifacts);
  scan.characters.forEach((gc) => {
    const key = charKeyOf(gc.key); if (!key) return;
    const loc = /^Traveler/.test(gc.key) ? 'Traveler' : gc.key; // Irminsul files the Traveler's gear under "Traveler"
    const w = (wByLoc[gc.key] || wByLoc[loc] || [])[0] || null;
    const arts = aByLoc[gc.key] || aByLoc[loc] || [];
    const e = makeEntry(key, gc, w, arts);
    roster[key] = e;
    // a scanned Traveler can play any element in gcsim; the export only knows the current one
    if (/^(aether|lumine)/.test(key)) Object.keys(TRAVELER_EL).forEach((el) => { const k = key.replace(/(aether|lumine)[a-z]+/, '$1' + el); if (GAME.chars[k] && !roster[k]) roster[k] = Object.assign({}, e, { key: k, travelerCopy: true }); });
  });
  return roster;
}

function makeEntry(key, gc, w, arts) {
  const level = gc.level || 1; const t = gc.talent || {};
  const talents = [t.auto || 1, t.skill || 1, t.burst || 1];
  const weapon = w ? { key: norm(w.key), name: (GAME.weapons[norm(w.key)] || {}).name || w.key, refine: w.refinement || 1, level: w.level || 1, maxLevel: Math.max(w.level || 1, ascMax(w.ascension)), rarity: (GAME.weapons[norm(w.key)] || {}).rarity || 3, known: !!GAME.weapons[norm(w.key)] } : null;
  const bySlot = {}; arts.forEach((a) => { bySlot[a.slotKey] = a; });
  const sets = {}; arts.forEach((a) => { const k = norm(a.setKey); sets[k] = (sets[k] || 0) + 1; });
  const setBonus = {}; Object.keys(sets).forEach((k) => { if (sets[k] >= 2) setBonus[k] = sets[k] >= 4 ? 4 : 2; });
  const mains = {}; SLOTS.forEach((s) => { const a = bySlot[s]; if (a && GOOD_STAT[a.mainStatKey]) mains[s] = [GOOD_STAT[a.mainStatKey], mainValue(GOOD_STAT[a.mainStatKey], a.rarity, a.level)]; });
  const subs = {}; SUB_ORDER.forEach((k) => { subs[k] = 0; });
  arts.forEach((a) => (a.substats || []).forEach((s) => {
    const k = GOOD_STAT[s.key]; if (!k || !SUB_UNIT[k] || !s.value) return;
    subs[k] += (/_$/.test(s.key) ? s.value / 100 : s.value) / SUB_UNIT[k];
  }));
  SUB_ORDER.forEach((k) => { subs[k] = Math.round(subs[k] * 100) / 100; });
  const cv = (subs.cr * SUB_UNIT.cr * 2 + subs.cd * SUB_UNIT.cd) * 100;
  // investment: level 25, talents 20, weapon 15, artifacts 40 (pieces × level × rarity)
  const artQ = SLOTS.reduce((acc, s) => { const a = bySlot[s]; if (!a) return acc; const r = a.rarity || 5; return acc + Math.min(1, (a.level || 0) / (r === 5 ? 20 : r === 4 ? 16 : 12)) * (r === 5 ? 1 : r === 4 ? 0.7 : 0.4); }, 0) / 5;
  const talQ = (Math.max(...talents) + talents.reduce((a, b) => a + b, 0) - Math.min(...talents)) / 3 / 9; // the two best talents matter most
  const wQ = weapon ? Math.min(1, weapon.level / 90) * (weapon.rarity >= 5 ? 1 : weapon.rarity === 4 ? 0.9 : 0.6) : 0;
  const score = Math.round(Math.min(1, level / 90) * 25 + Math.min(1, talQ) * 20 + wQ * 15 + artQ * 40);
  const ci = GAME.chars[key] || {};
  return { key, goodKey: gc.key, level, maxLevel: Math.max(level, ascMax(gc.ascension)), cons: gc.constellation || 0, talents, weapon, sets: setBonus,
    mains, subs, pieces: arts.length, cv, artQ, score, tier: score >= 75 ? 'built' : score >= 45 ? 'partial' : 'unbuilt',
    element: ci.element, rarity: ci.rarity, weaponType: ci.weapon };
}

export const TIER_LABEL = { built: 'Built', partial: 'Partly built', unbuilt: 'Unbuilt' };

/* Overwrite a lab/config model character with the player's own build (real main-stat values). */
export function applyMine(c, e) {
  c.level = e.level; c.maxLevel = e.maxLevel; c.cons = e.cons; c.talents = e.talents.slice();
  if (e.weapon && e.weapon.known) c.weapon = { name: e.weapon.key, refine: e.weapon.refine, level: e.weapon.level, maxLevel: e.weapon.maxLevel };
  c.sets = Object.assign({}, e.sets);
  c.mains = { sands: (e.mains.sands || ['atk%'])[0], goblet: (e.mains.goblet || ['atk%'])[0], circlet: (e.mains.circlet || ['atk%'])[0] };
  c.mainsActual = Object.assign({}, e.mains);
  c.subs = Object.assign({}, e.subs);
  c.editable = true; c.forceStats = true; c.dirtyStats = true; c.mine = true;
}

/* The "fully farmed" version of the player's character: their constellation and weapon, level 90,
 * talents at least 9/9/9 (or what the config used), and the config's KQM-standard artifacts. */
export function applyFarmed(c, e) {
  c.cons = e.cons;
  c.level = Math.max(90, e.level); c.maxLevel = Math.max(90, e.maxLevel);
  // talents to 9, except ones the community config itself leaves low (e.g. a support's normal attack)
  c.talents = e.talents.map((t, i) => Math.max(t, Math.min(9, (c.talents && c.talents[i]) || 9)));
  if (e.weapon && e.weapon.known) c.weapon = { name: e.weapon.key, refine: e.weapon.refine, level: 90, maxLevel: 90 };
}

export { MAIN_VALUE };
