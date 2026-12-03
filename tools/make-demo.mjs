// Generates data/demo-account.json: a made-up mid-game account in GOOD format,
// so visitors without an Irminsul scan can try the account assistant.
// Deterministic (seeded). Run:  node tools/make-demo.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GAME } from '../js/game-data.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const norm = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');
let seed = 20261203;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

// [character, level, cons, talents a/s/b, weapon, weapon level, refine, 4pc set (or [2pc,2pc]), sands, goblet, circlet, wanted subs, quality]
const B = 'built', P = 'partial', U = 'unbuilt';
const ROSTER = [
  ['RaidenShogun', 90, 0, [6, 9, 10], 'EngulfingLightning', 90, 1, 'EmblemOfSeveredFate', 'enerRech_', 'electro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'atk_', 'enerRech_'], B],
  ['Furina', 90, 0, [1, 9, 9], 'FavoniusSword', 90, 3, 'GoldenTroupe', 'hp_', 'hp_', 'critRate_', ['critRate_', 'critDMG_', 'hp_', 'enerRech_'], B],
  ['Xingqiu', 90, 6, [1, 9, 9], 'SacrificialSword', 90, 2, 'EmblemOfSeveredFate', 'atk_', 'hydro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'enerRech_', 'atk_'], B],
  ['Xiangling', 90, 6, [1, 8, 10], 'TheCatch', 90, 5, 'EmblemOfSeveredFate', 'enerRech_', 'pyro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'eleMas', 'enerRech_'], B],
  ['Bennett', 90, 5, [1, 8, 10], 'FavoniusSword', 90, 1, 'NoblesseOblige', 'enerRech_', 'hp_', 'heal_', ['enerRech_', 'hp_', 'critRate_', 'atk_'], B],
  ['KaedeharaKazuha', 90, 0, [1, 9, 9], 'FreedomSworn', 90, 1, 'ViridescentVenerer', 'eleMas', 'eleMas', 'eleMas', ['eleMas', 'enerRech_', 'critRate_', 'atk_'], B],
  ['Nahida', 90, 0, [1, 9, 9], 'SacrificialFragments', 90, 3, 'DeepwoodMemories', 'eleMas', 'dendro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'eleMas', 'enerRech_'], B],
  ['Neuvillette', 90, 0, [10, 8, 8], 'SacrificialJade', 90, 1, 'MarechausseeHunter', 'hp_', 'hydro_dmg_', 'critDMG_', ['critRate_', 'critDMG_', 'hp_', 'enerRech_'], B],
  ['Zhongli', 90, 0, [1, 9, 6], 'BlackTassel', 90, 5, 'TenacityOfTheMillelith', 'hp_', 'hp_', 'hp_', ['hp_', 'enerRech_', 'hp', 'critRate_'], B],
  ['Fischl', 90, 6, [6, 9, 8], 'TheStringless', 90, 3, 'GoldenTroupe', 'atk_', 'electro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'atk_', 'eleMas'], B],
  ['Yelan', 90, 0, [1, 9, 9], 'FavoniusWarbow', 90, 2, 'EmblemOfSeveredFate', 'hp_', 'hydro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'hp_', 'enerRech_'], B],
  ['Arlecchino', 80, 0, [6, 6, 4], 'WhiteTassel', 70, 5, 'FragmentOfHarmonicWhimsy', 'atk_', 'pyro_dmg_', 'critDMG_', ['critRate_', 'critDMG_', 'atk_', 'eleMas'], P],
  ['HuTao', 70, 1, [6, 4, 4], 'DragonsBane', 60, 5, ['CrimsonWitchOfFlames', 'GladiatorsFinale'], 'eleMas', 'pyro_dmg_', 'critRate_', ['critRate_', 'critDMG_', 'hp_', 'eleMas'], P],
  ['Sucrose', 80, 2, [1, 6, 6], 'SacrificialFragments', 70, 1, 'ViridescentVenerer', 'eleMas', 'eleMas', 'eleMas', ['eleMas', 'enerRech_', 'atk_', 'hp_'], P],
  ['KukiShinobu', 80, 2, [1, 6, 4], 'FavoniusSword', 70, 1, 'GildedDreams', 'eleMas', 'eleMas', 'eleMas', ['eleMas', 'hp_', 'enerRech_', 'critRate_'], P],
  ['Chevreuse', 70, 1, [1, 6, 6], 'FavoniusLance', 70, 1, 'NoblesseOblige', 'hp_', 'hp_', 'hp_', ['hp_', 'enerRech_', 'hp', 'critRate_'], P],
  ['Beidou', 70, 3, [1, 4, 4], 'Debateclub', 60, 2, null, null, null, null, [], P],
  ['Diona', 60, 2, [1, 2, 3], 'FavoniusWarbow', 40, 1, null, null, null, null, [], U],
  ['Layla', 50, 1, [1, 1, 1], 'HarbingerOfDawn', 40, 1, null, null, null, null, [], U],
  ['Noelle', 40, 4, [1, 1, 1], 'Whiteblind', 20, 1, null, null, null, null, [], U],
  ['Kaeya', 40, 1, [1, 1, 1], 'HarbingerOfDawn', 20, 1, null, null, null, null, [], U],
  ['Collei', 40, 3, [1, 1, 1], 'Slingshot', 1, 1, null, null, null, null, [], U],
  ['Amber', 20, 0, [1, 1, 1], 'Slingshot', 1, 1, null, null, null, null, [], U],
  ['Lisa', 20, 0, [1, 1, 1], 'TheWidsith', 1, 1, null, null, null, null, [], U],
  ['Barbara', 40, 2, [1, 1, 1], 'ThrillingTalesOfDragonSlayers', 50, 5, null, null, null, null, [], U],
  ['TravelerAnemo', 70, 2, [1, 4, 4], 'TravelersHandySword', 40, 1, null, null, null, null, [], P],
];

// average 5★ substat roll and 5★ main-stat maxima
const ROLL = { critRate_: 3.89, critDMG_: 7.77, atk_: 5.83, hp_: 5.83, def_: 7.29, enerRech_: 6.48, eleMas: 23.31, atk: 19.45, hp: 298.75, def: 23.15 };
const ALL_SUBS = Object.keys(ROLL);
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const bad = [];
const chk = (table, k, what) => { if (!GAME[table][norm(k)]) bad.push(`${what} ${k}`); };
const ascOf = (lvl) => [20, 40, 50, 60, 70, 80, 90].findIndex((m) => lvl <= m);

const characters = []; const weapons = []; const artifacts = [];
for (const [key, level, cons, tal, wKey, wLvl, ref, set, sands, goblet, circlet, want, q] of ROSTER) {
  if (!/^Traveler/.test(key)) chk('chars', key, 'character');
  chk('weapons', wKey, 'weapon');
  const loc = /^Traveler/.test(key) ? 'Traveler' : key;
  characters.push({ key, level, constellation: cons, ascension: ascOf(level), talent: { auto: tal[0], skill: tal[1], burst: tal[2] } });
  weapons.push({ key: wKey, level: wLvl, ascension: ascOf(wLvl), refinement: ref, location: loc, lock: true });
  if (!set) continue;
  const sets = Array.isArray(set) ? [set[0], set[0], set[1], set[1], set[0]] : [set, set, set, set, pick(['GladiatorsFinale', 'WanderersTroupe', 'NoblesseOblige', 'EmblemOfSeveredFate'])];
  sets.forEach((s) => chk('sets', s, 'set'));
  SLOTS.forEach((slot, i) => {
    const main = slot === 'flower' ? 'hp' : slot === 'plume' ? 'atk' : slot === 'sands' ? sands : slot === 'goblet' ? goblet : circlet;
    const lvl = q === B ? 20 : pick([12, 16, 16, 20]);
    // four substats: the wanted ones first (skipping the main stat), then filler
    const pool = want.filter((k) => k !== main);
    while (pool.length < 4) { const k = pick(ALL_SUBS); if (k !== main && !pool.includes(k)) pool.push(k); }
    const subs = (q === B ? pool.slice(0, 4) : [pool[0], pool[1], ...ALL_SUBS.filter((k) => k !== main && !pool.slice(0, 2).includes(k)).sort(() => rnd() - 0.5).slice(0, 2)]);
    const rolls = subs.map(() => 1);
    const ups = Math.floor(lvl / 4) + (rnd() < 0.3 ? 0 : -1) + 1; // 3- or 4-liner start
    for (let u = 0; u < ups; u++) { const r = rnd(); rolls[r < 0.4 ? 0 : r < 0.75 ? 1 : r < 0.9 ? 2 : 3]++; }
    artifacts.push({
      setKey: sets[i], slotKey: slot, level: lvl, rarity: 5, mainStatKey: main, location: loc, lock: true,
      substats: subs.map((k, j) => ({ key: k, value: Math.round(ROLL[k] * rolls[j] * (0.9 + rnd() * 0.2) * 10) / 10 })),
    });
  });
}
// some loose gear in the bag, like a real account
for (let i = 0; i < 40; i++) {
  const slot = pick(SLOTS);
  artifacts.push({ setKey: pick(['GladiatorsFinale', 'WanderersTroupe', 'EmblemOfSeveredFate', 'NoblesseOblige', 'GildedDreams']), slotKey: slot, level: pick([0, 0, 4, 8]), rarity: 5,
    mainStatKey: slot === 'flower' ? 'hp' : slot === 'plume' ? 'atk' : pick(['atk_', 'hp_', 'def_', 'eleMas']), location: '', lock: false,
    substats: ALL_SUBS.sort(() => rnd() - 0.5).slice(0, 3).map((k) => ({ key: k, value: ROLL[k] })) });
}

if (bad.length) { console.error('Unknown keys: ' + bad.join(', ')); process.exit(1); }
// a believable material bag: some talent books and weekly-boss drops for the roster's characters
const TM = JSON.parse(fs.readFileSync(path.join(root, 'data/talent-mats.json'), 'utf8'));
const materials = {};
characters.forEach((c) => Object.values(TM.chars[c.key] || {}).forEach((lv) => Object.values(lv).forEach((cost) => Object.keys(cost).forEach((m) => {
  if (m in materials) return; const kind = (TM.mats[m] || {}).kind;
  materials[m] = kind === 'teach' ? 10 + Math.floor(rnd() * 30) : kind === 'guide' ? 5 + Math.floor(rnd() * 30) : kind === 'phil' ? Math.floor(rnd() * 14) : kind === 'boss' ? Math.floor(rnd() * 6) : 1;
}))));
const out = { format: 'GOOD', version: 2, source: 'Demo account', characters, weapons, artifacts, materials };
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/demo-account.json'), JSON.stringify(out));
console.log(`demo: ${characters.length} characters, ${weapons.length} weapons, ${artifacts.length} artifacts`);
