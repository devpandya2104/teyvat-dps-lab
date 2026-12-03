/* gcsim config <-> editable team model.
 * Only the build lines (char / weapon / set / stats) and the target line are rewritten; the rotation script,
 * energy settings and anything we don't understand are kept byte for byte. */

// KQM-standard average 5★ substat roll values (what community configs use)
export const SUB_UNIT = { 'def%': 0.062, def: 19.68, hp: 253.94, 'hp%': 0.0496, atk: 16.54, 'atk%': 0.0496, er: 0.0551, em: 19.82, cr: 0.0331, cd: 0.0662 };
export const SUB_ORDER = ['cr', 'cd', 'atk%', 'hp%', 'def%', 'em', 'er', 'atk', 'hp', 'def'];
export const MAIN_VALUE = { 'hp%': 0.466, 'atk%': 0.466, 'def%': 0.583, er: 0.518, em: 187, cr: 0.311, cd: 0.622, heal: 0.359,
  'pyro%': 0.466, 'hydro%': 0.466, 'cryo%': 0.466, 'electro%': 0.466, 'anemo%': 0.466, 'geo%': 0.466, 'dendro%': 0.466, 'phys%': 0.583 };
export const MAIN_OPTIONS = {
  sands: ['atk%', 'hp%', 'def%', 'er', 'em'],
  goblet: ['pyro%', 'hydro%', 'cryo%', 'electro%', 'anemo%', 'geo%', 'dendro%', 'phys%', 'atk%', 'hp%', 'def%', 'em'],
  circlet: ['cr', 'cd', 'atk%', 'hp%', 'def%', 'em', 'heal'],
};
export const STAT_LABEL = { 'def%': 'DEF%', def: 'DEF', hp: 'HP', 'hp%': 'HP%', atk: 'ATK', 'atk%': 'ATK%', er: 'Energy Recharge', em: 'Elemental Mastery',
  cr: 'Crit Rate', cd: 'Crit DMG', heal: 'Healing Bonus', 'pyro%': 'Pyro DMG', 'hydro%': 'Hydro DMG', 'cryo%': 'Cryo DMG', 'electro%': 'Electro DMG',
  'anemo%': 'Anemo DMG', 'geo%': 'Geo DMG', 'dendro%': 'Dendro DMG', 'phys%': 'Physical DMG' };
export const STAT_SHORT = { 'def%': 'DEF%', def: 'DEF', hp: 'HP', 'hp%': 'HP%', atk: 'ATK', 'atk%': 'ATK%', er: 'ER', em: 'EM', cr: 'CR', cd: 'CD' };
// gcsim stat array index (pkg/core/attributes) -> config key
export const STAT_INDEX = { 1: 'def%', 2: 'def', 3: 'hp', 4: 'hp%', 5: 'atk', 6: 'atk%', 7: 'er', 8: 'em', 9: 'cr', 10: 'cd', 11: 'heal',
  12: 'pyro%', 13: 'hydro%', 14: 'cryo%', 15: 'electro%', 16: 'anemo%', 17: 'geo%', 18: 'dendro%', 19: 'phys%' };

const KEY_ALIAS = { 'physical%': 'phys%', 'phy%': 'phys%', 'hp_': 'hp%', 'atk_': 'atk%', 'def_': 'def%' };
const normKey = (k) => KEY_ALIAS[k.toLowerCase()] || k.toLowerCase();

function parseStats(body) {
  // "hp=4780 atk=311 atk%=0.466 cr=0.0331*10" -> [[key, total], ...] in order
  const out = [];
  body.replace(/([a-z%_]+)\s*=\s*([0-9.]+)(?:\s*\*\s*([0-9.]+))?/gi, (_, k, v, n) => { out.push([normKey(k), parseFloat(v) * (n ? parseFloat(n) : 1)]); return ''; });
  return out;
}
const round = (x, d) => { const p = Math.pow(10, d); return Math.round(x * p) / p; };
const fmtNum = (x) => String(round(x, 6));

/* Parse config text + gcsim's validated JSON into a model. */
export function parseTeam(text, validated) {
  const lines = text.split('\n');
  const chars = (validated.characters || []).map((vc) => ({
    key: vc.base.key, alias: null, level: vc.base.level, maxLevel: vc.base.max_level, cons: vc.base.cons,
    talents: [vc.talents.attack, vc.talents.skill, vc.talents.burst],
    weapon: { name: vc.weapon.name, refine: vc.weapon.refine, level: vc.weapon.level, maxLevel: vc.weapon.max_level },
    sets: Object.fromEntries(Object.entries(vc.sets || {}).map(([k, n]) => [k, +n])),
    mains: null, subs: null, editable: false, statLines: [], charLine: -1, weaponLine: -1, setLines: [],
    origin: { weapon: vc.weapon.name, sets: null },
  }));
  // find each character's lines by the order their "char" lines appear
  const aliasToChar = {}; let ci = 0;
  lines.forEach((raw, i) => {
    const l = raw.replace(/#.*$/, '').trim();
    const m = /^([a-z0-9_]+)\s+char\b/i.exec(l);
    if (m && chars[ci]) { chars[ci].alias = m[1]; chars[ci].charLine = i; aliasToChar[m[1].toLowerCase()] = chars[ci]; ci++; }
  });
  lines.forEach((raw, i) => {
    const l = raw.replace(/#.*$/, '').trim();
    const m = /^([a-z0-9_]+)\s+add\s+(weapon|set|stats)\b(.*)$/i.exec(l);
    if (!m) return;
    const c = aliasToChar[m[1].toLowerCase()]; if (!c) return;
    if (m[2] === 'weapon') c.weaponLine = i;
    else if (m[2] === 'set') c.setLines.push(i);
    else c.statLines.push({ i, stats: parseStats(m[3]) });
  });
  chars.forEach((c) => { c.origin.sets = JSON.stringify(c.sets); });
  chars.forEach((c) => {
    // main line: the stats line that has the flower/feather flats (hp=4780 atk=311)
    const main = c.statLines.find((s) => s.stats.some(([k, v]) => k === 'hp' && Math.abs(v - 4780) < 1) && s.stats.some(([k, v]) => k === 'atk' && Math.abs(v - 311) < 1));
    if (!main) return;
    const rest = main.stats.filter(([k, v]) => !((k === 'hp' && Math.abs(v - 4780) < 1) || (k === 'atk' && Math.abs(v - 311) < 1)));
    if (rest.length !== 3) return;
    c.mains = { sands: rest[0][0], goblet: rest[1][0], circlet: rest[2][0] };
    // keep the submitted value while a slot's main stat is unchanged (some configs use non-standard values)
    c.mainOrig = { sands: rest[0], goblet: rest[1], circlet: rest[2] };
    c.subs = {}; SUB_ORDER.forEach((k) => { c.subs[k] = 0; });
    let ok = true;
    c.statLines.filter((s) => s !== main).forEach((s) => s.stats.forEach(([k, v]) => {
      if (SUB_UNIT[k]) c.subs[k] = round(c.subs[k] + v / SUB_UNIT[k], 6); else ok = false;
    }));
    c.editable = ok;
    c.mainLine = main.i;
  });
  const targetLine = lines.findIndex((l) => /^\s*target\b/.test(l));
  const t = targetLine >= 0 ? lines[targetLine] : '';
  const lvl = /\blvl=(\d+)/.exec(t); const res = /\bresist=([0-9.]+)/.exec(t);
  return { text, lines, chars, targetLine, enemy: { level: lvl ? +lvl[1] : 100, resist: res ? +res[1] : 0.1 } };
}

const totalRolls = (subs) => SUB_ORDER.reduce((a, k) => a + (subs[k] || 0), 0);
export { totalRolls };

/* Write the model back into config text. Untouched characters keep their exact lines. */
export function buildConfig(team) {
  const lines = team.lines.slice();
  const drop = new Set();
  team.chars.forEach((c) => {
    const A = c.alias;
    if (c.charLine >= 0) {
      let l = lines[c.charLine];
      l = l.replace(/\blvl=\d+\/\d+/, `lvl=${c.level}/${c.maxLevel}`).replace(/\bcons=\d+/, `cons=${c.cons}`).replace(/\btalent=\d+(?:\s*,\s*\d+)*/, `talent=${c.talents.join(',')}`);
      lines[c.charLine] = l;
    }
    if (c.weaponLine >= 0) {
      if (c.weapon.name !== c.origin.weapon) lines[c.weaponLine] = `${A} add weapon="${c.weapon.name}" refine=${c.weapon.refine} lvl=${c.weapon.level}/${c.weapon.maxLevel};`;
      else lines[c.weaponLine] = lines[c.weaponLine].replace(/\brefine=\d+/, `refine=${c.weapon.refine}`).replace(/\blvl=\d+\/\d+/, `lvl=${c.weapon.level}/${c.weapon.maxLevel}`);
    }
    if (JSON.stringify(c.sets) !== c.origin.sets) {
      const text = Object.keys(c.sets).filter((k) => c.sets[k] > 0).map((k) => `${A} add set="${k}" count=${c.sets[k]};`).join('\n');
      if (c.setLines.length) {
        c.setLines.forEach((i) => drop.add(i));
        lines[c.setLines[0]] = text;
        drop.delete(c.setLines[0]);
      } else if (text) {
        const at = c.weaponLine >= 0 ? c.weaponLine : c.charLine;
        if (at >= 0) lines[at] += '\n' + text;
      }
    }
    if (c.editable && c.dirtyStats) {
      // a slot keeps its real (scanned) or submitted value while its main stat is unchanged
      const mv = (slot) => {
        const k = c.mains[slot]; const a = c.mainsActual && c.mainsActual[slot]; const o = c.mainOrig && c.mainOrig[slot];
        return `${k}=${a && a[0] === k ? fmtNum(a[1]) : o && o[0] === k ? fmtNum(o[1]) : MAIN_VALUE[k]}`;
      };
      const flat = c.mainsActual ? ['flower', 'plume'].filter((s) => c.mainsActual[s]).map((s) => `${c.mainsActual[s][0]}=${fmtNum(c.mainsActual[s][1])}`).join(' ') : 'hp=4780 atk=311';
      const mainSlots = c.mainsActual ? ['sands', 'goblet', 'circlet'].filter((s) => c.mainsActual[s] || !c.mine) : ['sands', 'goblet', 'circlet'];
      const mainText = `${A} add stats ${[flat, ...mainSlots.map(mv)].filter(Boolean).join(' ')}; #main`;
      const body = SUB_ORDER.filter((k) => c.subs[k] > 0).map((k) => `${k}=${fmtNum(SUB_UNIT[k])}*${fmtNum(c.subs[k])}`).join(' ');
      const subText = body ? `${A} add stats ${body};` : '';
      if (c.forceStats) {
        // replace every stats line this character had (works for configs with custom stat layouts)
        const idx = c.statLines.map((s) => s.i);
        const text = [mainText, subText].filter(Boolean).join('\n');
        if (idx.length) { idx.forEach((i) => drop.add(i)); drop.delete(idx[0]); lines[idx[0]] = text; }
        else { const at = c.setLines.length ? c.setLines[c.setLines.length - 1] : c.weaponLine >= 0 ? c.weaponLine : c.charLine; lines[at] += '\n' + text; }
      } else {
        lines[c.mainLine] = mainText;
        const subLines = c.statLines.filter((s) => s.i !== c.mainLine).map((s) => s.i);
        if (subLines.length) { subLines.forEach((i) => drop.add(i)); drop.delete(subLines[0]); lines[subLines[0]] = subText; }
        else if (subText) lines[c.mainLine] += '\n' + subText;
      }
    }
  });
  if (team.targetLine >= 0) {
    lines[team.targetLine] = lines[team.targetLine].replace(/\blvl=\d+/, `lvl=${team.enemy.level}`).replace(/\bresist=[0-9.]+/, `resist=${team.enemy.resist}`);
  }
  return lines.filter((_, i) => !drop.has(i)).join('\n');
}

/* GOOD (Irminsul / Genshin Optimizer) character -> overwrite a model character's build. */
const GOOD_STAT = { hp: 'hp', hp_: 'hp%', atk: 'atk', atk_: 'atk%', def: 'def', def_: 'def%', eleMas: 'em', enerRech_: 'er', critRate_: 'cr', critDMG_: 'cd',
  heal_: 'heal', pyro_dmg_: 'pyro%', hydro_dmg_: 'hydro%', cryo_dmg_: 'cryo%', electro_dmg_: 'electro%', anemo_dmg_: 'anemo%', geo_dmg_: 'geo%', dendro_dmg_: 'dendro%', physical_dmg_: 'phys%' };
export const gcsimKeyOfGood = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
const ascMax = (asc) => [20, 40, 50, 60, 70, 80, 90][Math.min(6, asc || 0)];

export function applyGood(c, good, goodCharKey) {
  const gc = good.characters.find((x) => x.key === goodCharKey); if (!gc) return 'Character not in your scan';
  c.level = gc.level; c.maxLevel = Math.max(gc.level, ascMax(gc.ascension)); c.cons = gc.constellation || 0;
  c.talents = [gc.talent.auto, gc.talent.skill, gc.talent.burst];
  const w = (good.weapons || []).find((x) => x.location === goodCharKey);
  if (w) c.weapon = { name: gcsimKeyOfGood(w.key), refine: w.refinement || 1, level: w.level, maxLevel: Math.max(w.level, ascMax(w.ascension)) };
  const arts = (good.artifacts || []).filter((a) => a.location === goodCharKey);
  const counts = {}; arts.forEach((a) => { const k = gcsimKeyOfGood(a.setKey); counts[k] = (counts[k] || 0) + 1; });
  c.sets = {}; Object.keys(counts).forEach((k) => { if (counts[k] >= 2) c.sets[k] = counts[k] >= 4 ? 4 : 2; });
  if (c.editable) {
    const bySlot = {}; arts.forEach((a) => { bySlot[a.slotKey] = a; });
    ['sands', 'goblet', 'circlet'].forEach((s) => { const a = bySlot[s]; if (a && GOOD_STAT[a.mainStatKey] && MAIN_VALUE[GOOD_STAT[a.mainStatKey]]) c.mains[s] = GOOD_STAT[a.mainStatKey]; });
    SUB_ORDER.forEach((k) => { c.subs[k] = 0; });
    arts.forEach((a) => (a.substats || []).forEach((s) => {
      const k = GOOD_STAT[s.key]; if (!k || !SUB_UNIT[k]) return;
      const v = /_$/.test(s.key) ? s.value / 100 : s.value;
      c.subs[k] = round(c.subs[k] + v / SUB_UNIT[k], 6);
    }));
    c.dirtyStats = true;
  }
  return null;
}
