/* Account advisor: find the teams a player can actually run, simulate them with the player's own builds,
 * and work out what to build next. Everything here is derived from gcsim results, not hand-written tier lists. */
import { GAME } from './game-data.js';
import { engine } from './engine.js';
import { parseTeam, buildConfig } from './build.js';
import { applyMine, applyFarmed } from './scan.js';
import { teamsWhere } from './db.js';

export const ITER_SCREEN = 60;   // runs per team while analysing (±1–2%)
const MAX_TEAMS = 36;           // team line-ups simulated with the player's builds
const MAX_DEEP = 14;            // of those, how many also get "fully farmed" and AoE runs
export const STD_ENEMY = { level: 100, resist: 0.1 };

const setKey = (chars) => chars.slice().sort().join('+');
const isTraveler = (k) => /^(aether|lumine)/.test(k);

// ---------- candidates ----------
async function fetchCandidates(roster, onStep) {
  const owned = new Set(Object.keys(roster));
  // The API takes at most 40 names per list and about 90 per search, so "none of these" is
  // split into chunks and capped: 5★ first (they fill the top of the DPS table), Travelers last.
  // Teams with an unowned character outside the cap are dropped below, client-side.
  const rank = (k) => (/^(aether|lumine)/.test(k) ? 2 : (GAME.chars[k].rarity === 5 ? 0 : 1));
  const unowned = Object.keys(GAME.chars).filter((k) => !owned.has(k)).sort((a, b) => rank(a) - rank(b)).slice(0, 88);
  const nin = []; for (let i = 0; i < unowned.length; i += 40) nin.push({ 'summary.char_names': { $nin: unowned.slice(i, i + 40) } });
  const onlyOwned = nin.length === 0 ? {} : nin.length === 1 ? nin[0] : { $and: nin };
  const invested = Object.values(roster).filter((e) => !e.travelerCopy).sort((a, b) => b.score - a.score).slice(0, 10).map((e) => e.key);
  const jobs = [];
  for (let skip = 0; skip < 500; skip += 100) jobs.push(() => teamsWhere(onlyOwned, 100, skip));
  invested.forEach((k) => jobs.push(() => teamsWhere({ $and: [{ 'summary.char_names': { $in: [k] } }, ...nin] }, 100, 0)));
  const nearJobs = invested.slice(0, 6).map((k) => () => teamsWhere({ 'summary.char_names': { $in: [k] } }, 100, 0));
  const all = []; const near = []; let done = 0; const total = jobs.length + nearJobs.length;
  const runJobs = async (list, sink) => {
    const queue = list.slice();
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (queue.length) { const j = queue.shift(); try { sink.push(...(await j())); } catch (e) { console.warn(e); } done++; onStep(done, total); }
    }));
  };
  await runJobs(jobs, all);
  await runJobs(nearJobs, near);
  // group the player's teams by line-up
  const sets = new Map();
  const seen = new Set();
  all.forEach((t) => {
    if (seen.has(t.id) || t.chars.length !== 4 || !t.chars.every((c) => owned.has(c))) return; seen.add(t.id);
    const k = setKey(t.chars);
    if (!sets.has(k)) sets.set(k, { key: k, chars: t.chars.slice().sort(), configs: [] });
    sets.get(k).configs.push(t);
  });
  sets.forEach((s) => {
    s.configs.forEach((t) => {
      // configs written for constellations the player doesn't have are less likely to translate
      const excess = t.team.reduce((a, m) => a + Math.max(0, (m.cons || 0) - ((roster[m.name] || {}).cons || 0)), 0);
      t.fit = t.dps * Math.pow(0.88, excess); t.consExcess = excess;
    });
    s.configs.sort((a, b) => b.fit - a.fit);
    s.est = s.configs[0].fit; s.communityBest = Math.max(...s.configs.map((c) => c.dps));
  });
  const nearMap = new Map();
  near.forEach((t) => {
    if (t.chars.length !== 4) return;
    const missing = t.chars.filter((c) => !owned.has(c));
    if (missing.length !== 1) return;
    const k = setKey(t.chars);
    const cur = nearMap.get(k);
    if (!cur || t.dps > cur.dps) nearMap.set(k, { key: k, chars: t.chars, missing: missing[0], dps: t.dps, id: t.id, description: t.description });
  });
  return { sets: [...sets.values()], near: [...nearMap.values()].sort((a, b) => b.dps - a.dps).slice(0, 12), invested };
}

function pickForSim(sets, invested) {
  const sorted = sets.slice().sort((a, b) => b.est - a.est);
  const chosen = sorted.slice(0, MAX_TEAMS - 8);
  const has = (s) => chosen.includes(s);
  // make sure the player's most-built characters each get a couple of line-ups
  invested.forEach((k) => {
    const mine = sorted.filter((s) => s.chars.includes(k));
    let n = chosen.filter((s) => s.chars.includes(k)).length;
    for (const s of mine) { if (n >= 2 || chosen.length >= MAX_TEAMS) break; if (!has(s)) { chosen.push(s); n++; } }
  });
  return chosen;
}

// ---------- config preparation ----------
/* Standard single target (or 3 targets for AoE), the player's builds or the "fully farmed" variant. */
export async function prepare(config, mode, roster, opts = {}) {
  let text = config.replace(/\r/g, '');
  const lines = text.split('\n');
  let firstTarget = -1;
  const kept = lines.filter((l, i) => { if (/^\s*target\b/.test(l)) { if (firstTarget < 0) { firstTarget = i; return true; } return false; } return true; });
  text = kept.join('\n');
  const validated = await engine.validate(text);
  const team = parseTeam(text, validated);
  team.enemy = Object.assign({}, STD_ENEMY);
  team.chars.forEach((c, i) => {
    const e = roster[c.key]; if (!e) return;
    const m = typeof mode === 'function' ? mode(i) : mode;
    if (m === 'mine') applyMine(c, e);
    else if (m === 'farmed') applyFarmed(c, e);
    else if (m === 'levels') { const cfgTalents = c.talents.slice(); applyMine(c, e); c.talents = cfgTalents; applyFarmed(c, e); }
  });
  let out = buildConfig(team);
  if (opts.aoe) {
    const ls = out.split('\n'); const ti = ls.findIndex((l) => /^\s*target\b/.test(l));
    if (ti >= 0) {
      const base = ls[ti].replace(/\s*;\s*$/, '');
      const at = (x) => (/\bpos=/.test(base) ? base.replace(/\bpos=[-0-9.]+,[-0-9.]+/, `pos=${x},2.4`) : `${base} pos=${x},2.4`) + ';';
      ls.splice(ti + 1, 0, at(1.6), at(-1.6));
      out = ls.join('\n');
    }
  }
  return { config: out, team };
}

// ---------- simulate ----------
function digest(res, chars) {
  const S = res.statistics; const dur = S.duration.mean || 1;
  const m = (x) => (x ? x.mean : 0);
  return {
    dps: S.dps.mean, sd: S.dps.sd, duration: dur, total: S.total_damage.mean,
    chars: chars.map((k, i) => ({
      key: k,
      dps: m((S.character_dps || [])[i]),
      field: m((S.field_time || [])[i]),
      energyWait: m(((S.failed_actions || [])[i] || {}).insufficient_energy),
      endEnergy: m(((S.end_stats || [])[i] || {}).ending_energy),
      actions: Object.fromEntries(Object.entries(((S.character_actions || [])[i] || {}).sources || {}).map(([a, v]) => [a, v.mean])),
      reactions: Object.fromEntries(Object.entries(((S.source_reactions || [])[i] || {}).sources || {}).map(([a, v]) => [a, v.mean])),
      er: (((res.character_details || [])[i] || {}).snapshot || [])[7],
    })),
    elements: Object.fromEntries(Object.entries(S.element_dps || {}).map(([e, v]) => [e, v.mean]).filter(([, v]) => v > 0)),
    hps: m(S.hps), shield: m(((S.shields || {}).effective || {}).uptime),
    auras: Object.fromEntries(Object.entries(((S.target_aura_uptime || [])[0] || {}).sources || {}).map(([a, v]) => [a, v.mean])),
  };
}

async function simTeam(set, roster, mode, opts, iters) {
  const tried = opts.configs || set.configs.slice(0, 3);
  let lastErr;
  for (const cfg of tried) {
    try {
      const p = await prepare(cfg.config, mode, roster, opts);
      const res = await engine.run(p.config, iters);
      return { cfg, result: digest(res, p.team.chars.map((c) => c.key)), order: p.team.chars.map((c) => c.key) };
    } catch (e) { if (e.message === 'cancelled') throw e; lastErr = e; }
  }
  throw lastErr || new Error('no config');
}

/* The full analysis. onProgress({stage, done, total, label}). */
export async function analyze(roster, onProgress) {
  await engine.start((s) => s && onProgress({ stage: 'engine', label: s }));
  onProgress({ stage: 'fetch', done: 0, total: 1, label: 'Finding every community team you can build…' });
  const cand = await fetchCandidates(roster, (d, t) => onProgress({ stage: 'fetch', done: d, total: t, label: 'Finding every community team you can build…' }));
  const chosen = pickForSim(cand.sets, cand.invested);
  const teams = [];
  let i = 0;
  for (const s of chosen) {
    onProgress({ stage: 'sim', done: i, total: chosen.length, label: `Simulating with your builds: ${s.chars.map((k) => (GAME.chars[k] || {}).name || k).join(' · ')}` });
    try {
      const r = await simTeam(s, roster, 'mine', {}, ITER_SCREEN);
      teams.push({ key: s.key, order: r.order, configId: r.cfg.id, community: r.cfg.dps, communityBest: s.communityBest, consExcess: r.cfg.consExcess, description: r.cfg.description, submitter: r.cfg.submitter, mine: r.result });
    } catch (e) { if (e.message === 'cancelled') throw e; console.warn('skip', s.key, e.message); }
    i++;
  }
  // deeper look at the most promising: what they'd do fully farmed, and against 3 enemies
  const byMine = teams.slice().sort((a, b) => b.mine.dps - a.mine.dps);
  const byPotential = teams.slice().sort((a, b) => b.community - a.community);
  const deep = [...new Set([...byMine.slice(0, 9), ...byPotential.slice(0, 7)])].slice(0, MAX_DEEP);
  let j = 0;
  for (const t of deep) {
    const s = cand.sets.find((x) => x.key === t.key); const cfg = s.configs.find((c) => c.id === t.configId);
    onProgress({ stage: 'deep', done: j, total: deep.length, label: `Testing potential and AoE: ${t.order.map((k) => (GAME.chars[k] || {}).name || k).join(' · ')}` });
    try { t.farmed = (await simTeam(s, roster, 'farmed', { configs: [cfg] }, ITER_SCREEN)).result; } catch (e) { if (e.message === 'cancelled') throw e; }
    try { t.aoe = (await simTeam(s, roster, 'mine', { configs: [cfg], aoe: true }, ITER_SCREEN)).result; } catch (e) { if (e.message === 'cancelled') throw e; }
    j++;
  }
  // other line-ups (not simulated) are still useful for substitutions
  const others = cand.sets.map((s) => ({ key: s.key, chars: s.chars, community: s.configs[0].dps, id: s.configs[0].id }));
  return { at: Date.now(), teams, others, near: cand.near, version: 1 };
}

/* One character farmed at a time: which upgrade moves this team the most. */
export async function upgradeGains(config, roster, onProgress) {
  const p0 = await prepare(config, 'mine', roster);
  const order = p0.team.chars.map((c) => c.key);
  const base = digest(await engine.run(p0.config, 100), order).dps;
  const out = [];
  for (let i = 0; i < order.length; i++) {
    onProgress && onProgress(i, order.length);
    const p = await prepare(config, (k) => (k === i ? 'farmed' : 'mine'), roster);
    const d = digest(await engine.run(p.config, 100), order).dps;
    const want = p.team.chars[i];
    // split the gain: levels + talents + weapon level alone (keeping the player's artifacts) vs the artifacts
    let levels = null;
    if (d / base - 1 > 0.01) {
      const q = await prepare(config, (k) => (k === i ? 'levels' : 'mine'), roster);
      levels = digest(await engine.run(q.config, 100), order).dps / base - 1;
    }
    out.push({ key: order[i], gain: d / base - 1, dps: d, levels, target: { sets: want.sets, mains: want.mains, subs: Object.assign({}, want.subs), talents: want.talents, level: want.level, weapon: want.weapon } });
  }
  return { base, gains: out.sort((a, b) => b.gain - a.gain) };
}

/* One replayed run with full logs: who buffs the main DPS, who heals, what the rotation looks like. */
export async function teamDetails(config, roster, order, mainIndex) {
  const p = await prepare(config, 'mine', roster);
  const s = await engine.sample(p.config, '7');
  const names = order;
  const teamOf = (key) => {
    const k = key.toLowerCase();
    for (let i = 0; i < names.length; i++) { const n = names[i].replace(/^(aether|lumine)/, 'traveler'); if (k.startsWith(names[i]) || k.startsWith(n) || k.startsWith(n.slice(0, 5))) return i; }
    for (let i = 0; i < p.team.chars.length; i++) {
      const c = p.team.chars[i]; const w = c.weapon.name; const sets = Object.keys(c.sets);
      if (w && (k.startsWith(w.slice(0, 6)) || (k.startsWith('millennial') && /freedomsworn|songofbrokenpines/.test(w)))) return i;
      if (sets.some((st) => SET_PREFIX[st] && SET_PREFIX[st].some((pre) => k.startsWith(pre)))) return i;
    }
    return -1;
  };
  const buffs = {}; const shred = {}; const heal = {};
  (s.logs || []).forEach((l) => {
    if (l.event === 'status' && /^(stat|attack) mod added$/.test(l.msg) && l.char_index === mainIndex) {
      const key = (l.logs || {}).key || ''; const src = teamOf(key);
      if (src >= 0 && src !== mainIndex) (buffs[src] = buffs[src] || new Set()).add(key);
    } else if (l.event === 'status' && l.msg === 'enemy mod added') {
      const key = (l.logs || {}).key || ''; const src = teamOf(key); if (src >= 0) (shred[src] = shred[src] || new Set()).add(key);
    } else if (l.event === 'heal') {
      const src = teamOf(String(l.msg || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      if (src >= 0) heal[src] = (heal[src] || 0) + (((l.logs || {})['final amount']) || 0);
    }
  });
  const actions = (s.logs || []).filter((l) => l.event === 'action').map((l) => ({ f: l.frame, c: l.char_index, a: (l.logs && l.logs.action) || l.msg }));
  return {
    buffs: Object.fromEntries(Object.entries(buffs).map(([k, v]) => [k, [...v]])),
    shred: Object.fromEntries(Object.entries(shred).map(([k, v]) => [k, [...v]])),
    heal, duration: actions.length ? actions[actions.length - 1].f / 60 : 0, rotation: rotationText(actions, names),
  };
}

const SET_PREFIX = {
  tenacityofthemillelith: ['tom-'], noblesseoblige: ['nob-'], scrolloftheheroofcindercity: ['scroll-'], viridescentvenerer: ['vv-'],
  instructor: ['instructor'], deepwoodmemories: ['dm-', 'deepwood'], archaicpetra: ['archaic', 'ap-'], songofdayspast: ['sodp', 'songofdayspast'],
  goldentroupe: ['golden'], nighttimewhispersintheechoingwoods: ['nighttime'], vourukashasglow: ['vg-'], obsidiancodex: ['obsidian'],
  silkenmoonsserenade: ['silken'], nightoftheskysunveiling: ['sky'], gildeddreams: ['gd-'], emblemofseveredfate: ['esf-', 'emblem'],
};

/* First ~24 s of the rotation as text: "Furina E Q → Shenhe E Q → Skirk Q E N×6 CA". */
function rotationText(actions, names) {
  const L = { skill: 'E', burst: 'Q', attack: 'N', charge: 'CA', aim: 'Aim', high_plunge: 'Plunge', low_plunge: 'Plunge', jump: 'Jump' };
  const steps = []; let cur = null;
  actions.forEach((a) => {
    if (a.f > 24 * 60) return;
    const lab = L[a.a]; if (!lab) return;
    if (!cur || cur.c !== a.c) { cur = { c: a.c, acts: [] }; steps.push(cur); }
    const last = cur.acts[cur.acts.length - 1];
    if (last && last.l === lab && (lab === 'N' || lab === 'CA' || lab === 'Aim')) last.n++; else cur.acts.push({ l: lab, n: 1 });
  });
  return steps.map((s) => ({ c: s.c, key: names[s.c], text: s.acts.map((x) => (x.n > 1 ? `${x.l}×${x.n}` : x.l)).join(' ') }));
}

// ---------- reading the results ----------
export const REACTIONS = {
  freeze: ['Freeze', 'Hydro + Cryo hold enemies in place; Cryo hits deal full damage while they are frozen.'],
  melt: ['Melt', 'Pyro and Cryo multiply each other’s hits by up to 2×.'],
  vaporize: ['Vaporize', 'Hydro and Pyro multiply each other’s hits by up to 2×.'],
  overload: ['Overload', 'Pyro + Electro explosions.'], superconduct: ['Superconduct', 'Cryo + Electro cut Physical RES.'],
  electrocharged: ['Electro-Charged', 'Hydro + Electro deal repeated damage over time.'],
  swirl: ['Swirl', 'Anemo spreads elements and shreds RES with Viridescent Venerer.'],
  crystallize: ['Crystallize', 'Geo creates shields from other elements.'],
  bloom: ['Bloom', 'Dendro + Hydro create Dendro Cores that explode.'], hyperbloom: ['Hyperbloom', 'Electro turns Dendro Cores into homing projectiles.'],
  burgeon: ['Burgeon', 'Pyro detonates Dendro Cores in an AoE.'], quicken: ['Quicken', 'Dendro + Electro aura that enables Aggravate and Spread.'],
  aggravate: ['Aggravate', 'Electro hits on Quickened enemies deal bonus damage.'], spread: ['Spread', 'Dendro hits on Quickened enemies deal bonus damage.'],
  burning: ['Burning', 'Dendro + Pyro burn over time.'], shatter: ['Shatter', 'Heavy hits break frozen enemies.'],
  lunarcharged: ['Lunar-Charged', 'Hydro + Electro with a Lunar character: big Lunar reaction damage.'],
  lunarbloom: ['Lunar-Bloom', 'Lunar Bloom reaction damage.'], lunarcrystallize: ['Lunar-Crystallize', 'Lunar Crystallize reaction damage.'],
};
export function reactionOf(r) {
  const tot = {};
  r.chars.forEach((c) => Object.entries(c.reactions).forEach(([k, v]) => { const b = k.replace(/-?(pyro|hydro|cryo|electro)$/, '').replace(/[^a-z]/g, ''); tot[b] = (tot[b] || 0) + v; }));
  return Object.entries(tot).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, count: v, per: v / (r.duration / 60) }));
}

export function rolesOf(r) {
  const total = r.dps || 1; const dur = r.duration || 1;
  const chars = r.chars.map((c, i) => ({ i, key: c.key, share: c.dps / total, field: c.field / dur }));
  const mainIdx = chars.slice().sort((a, b) => (b.share * 0.7 + b.field * 0.3) - (a.share * 0.7 + a.field * 0.3))[0].i;
  return chars.map((c) => {
    let role;
    if (c.i === mainIdx) role = c.field >= 0.35 ? 'On-field DPS' : 'Main DPS (off-field)';
    else if (c.field >= 0.35) role = c.share >= 0.2 ? 'On-field sub-DPS' : 'On-field driver';
    else if (c.share >= 0.18) role = 'Off-field DPS';
    else if (c.share >= 0.07) role = 'Sub-DPS / support';
    else role = 'Support';
    return Object.assign(c, { role, main: c.i === mainIdx });
  });
}

/* Swaps and button presses per minute: a practical "how hard is this to play" signal. */
export function complexityOf(r) {
  const min = (r.duration || 60) / 60;
  let swaps = 0, presses = 0;
  r.chars.forEach((c) => { swaps += c.actions.swap || 0; presses += (c.actions.skill || 0) + (c.actions.burst || 0); });
  const spm = swaps / min, ppm = presses / min;
  const score = spm + ppm * 0.35;
  return { swapsPerMin: spm, pressesPerMin: ppm, score, label: score < 19 ? 'Easy' : score < 25 ? 'Moderate' : 'Demanding' };
}

/* What each member still needs, judged against what the team's config assumes. */
export function needsOf(e) {
  const out = [];
  if (!e) return out;
  if (e.level < 80) out.push(`level ${e.level} → 90`);
  const top2 = e.talents.slice().sort((a, b) => b - a).slice(0, 2);
  if (top2[0] < 8 || top2[1] < 6) out.push(`talents ${e.talents.join('/')} → 8+`);
  if (e.artQ < 0.75) out.push(e.pieces < 5 ? `artifacts (${e.pieces}/5 equipped)` : 'level up artifacts');
  if (e.weapon && e.weapon.level < 80) out.push(`weapon level ${e.weapon.level}`);
  return out;
}
export const costOf = (keys, roster) => keys.reduce((a, k) => a + needsOf(roster[k]).reduce((b, n) => b + (/artifacts/.test(n) ? 2 : 1), 0), 0);
