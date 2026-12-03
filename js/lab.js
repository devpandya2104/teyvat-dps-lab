/* Team Lab: edit a community team's builds, simulate with gcsim, read the results. */
import { GAME } from './game-data.js';
import { shortName } from './ui.js';
import { $, $$, esc, icon, nameOf, elementOf, info, fmt, full, pct, ago, store, cap } from './ui.js';
import { teamById, DB_SITE } from './db.js';
import { engine } from './engine.js';
import { loadScan, buildRoster, applyMine } from './scan.js';
import { parseTeam, buildConfig, SUB_UNIT, SUB_ORDER, MAIN_OPTIONS, MAIN_VALUE, STAT_LABEL, STAT_SHORT, totalRolls } from './build.js';

const LEVELS = [[100, 100], [95, 100], [90, 90], [80, 90], [80, 80], [70, 80], [70, 70], [60, 70], [60, 60], [50, 60], [50, 50], [40, 50], [40, 40], [20, 40], [20, 20], [1, 20]];
const ITERS = [100, 300, 1000];
const ACTION_LABEL = { skill: 'E', burst: 'Q', attack: 'N', charge: 'CA', aim: 'Aim', high_plunge: 'P', low_plunge: 'P', dash: '', jump: '', swap: '', walk: '', wait: '' };

let L = null; // lab state

export function leaveLab() { if (L) { engine.cancel(); L = null; } }

export async function renderLab(app, id, mine) {
  const scan = loadScan();
  L = { id, sel: 0, iters: store.get('iters', 300), tab: 'hits', hitChar: -1, raw: null, running: false, result: null, sample: null, pinned: null, roster: scan ? buildRoster(scan) : null };
  const me = L;
  app.innerHTML = `<a class="back" href="javascript:history.back()">← Back</a><div class="loading" id="labload"><span class="spinner"></span><div id="labstat" class="status" style="margin-top:10px">Loading team…</div></div>`;
  const stat = (s) => { const el = $('#labstat'); if (el && s) el.textContent = s; };
  let entry;
  try { entry = await teamById(id); } catch (e) { entry = null; }
  if (me !== L) return;
  if (!entry) { $('#labload').innerHTML = `<p class="err">This team couldn't be loaded from the KQM database.</p>`; return; }
  try { await engine.start(stat); } catch (e) { $('#labload').innerHTML = `<p class="err">The simulator failed to start: ${esc(e.message)}</p>`; return; }
  stat('Reading the team…');
  let validated;
  try { validated = await engine.validate(entry.config); } catch (e) {
    if (me !== L) return;
    $('#labload').innerHTML = `<p class="err">gcsim couldn't read this config: ${esc(e.message)}</p><p class="muted">It may use a newer gcsim feature than this build supports.</p>`; return;
  }
  if (me !== L) return;
  L.entry = entry;
  L.team = parseTeam(entry.config, validated);
  L.pristine = JSON.stringify(snapshotModel(L.team));
  const main = L.team.chars.findIndex((c) => c.key === (entry.chars[0]));
  L.sel = main >= 0 ? main : 0;
  if (mine && L.roster) useMyBuilds(true);
  document.title = `${L.team.chars.map((c) => nameOf('char', c.key)).join(' · ')} · Teyvat DPS Lab`;
  draw(app);
}

const snapshotModel = (t) => ({ chars: t.chars.map((c) => ({ level: c.level, maxLevel: c.maxLevel, cons: c.cons, talents: c.talents, weapon: c.weapon, sets: c.sets, mains: c.mains, subs: c.subs, editable: c.editable })), enemy: t.enemy });
const clearMine = (c) => { c.dirtyStats = false; c.forceStats = false; c.mine = false; delete c.mainsActual; };

/* Swap every owned character to the scanned build. */
function useMyBuilds(quiet) {
  const done = [];
  L.team.chars.forEach((c) => { const e = L.roster[c.key]; if (e) { applyMine(c, e); done.push(shortName(c.key)); } });
  L.team.enemy = { level: 100, resist: 0.1 };
  const missing = L.team.chars.filter((c) => !L.roster[c.key]).map((c) => nameOf('char', c.key));
  L.mineNote = done.length ? `Using your builds for ${done.join(', ')}${missing.length ? `; ${missing.join(', ')} (not owned) keep the community build` : ''}.` : '';
  if (!quiet) toast(L.mineNote || "You don't own anyone in this team.");
}
function restore(t, snap) {
  snap = JSON.parse(snap);
  t.chars.forEach((c, i) => { Object.assign(c, JSON.parse(JSON.stringify(snap.chars[i]))); clearMine(c); });
  t.enemy = snap.enemy;
}
const charDirty = (i) => JSON.stringify(snapshotModel(L.team).chars[i]) !== JSON.stringify(JSON.parse(L.pristine).chars[i]);
const currentConfig = () => (L.raw != null ? L.raw : buildConfig(L.team));

// ---------- layout ----------
function draw(app) {
  const e = L.entry;
  app.innerHTML = `
    <a class="back" href="#/c/${encodeURIComponent(e.chars[0])}">← ${esc(nameOf('char', e.chars[0]))} teams</a>
    <div class="lab-head">
      <div><div class="lbl">Team lab</div><h1>${L.team.chars.map((c) => esc(nameOf('char', c.key))).join(' · ')}</h1>
        <div class="credit">Community config by <b>${esc(e.submitter)}</b> · ${ago(e.created)} · from the <a href="${DB_SITE}" target="_blank" rel="noopener">KQM gcsim database</a> · submitted DPS <b>${fmt(e.dps)}</b></div></div>
      <div class="row">
        ${L.roster ? `<button class="btn small" id="useAll" title="Swap every character you own to your scanned build">Use my builds (${L.team.chars.filter((c) => L.roster[c.key]).length}/${L.team.chars.length})</button>` : `<a class="btn small ghost" href="#/account" title="Load your Irminsul scan to use your own characters">⇪ Load my scan</a>`}
        <button class="btn small ghost" id="resetAll" title="Undo every change">Reset team</button>
      </div>
    </div>
    ${e.description ? `<p class="muted" style="margin:-4px 0 14px;max-width:900px">${esc(e.description)}</p>` : ''}
    ${L.mineNote ? `<p class="mine-note">✓ ${esc(L.mineNote)} Enemy set to level 100, 10% resistance. "Reset team" goes back to the community builds.</p>` : ''}
    <div class="lab">
      <div class="panel" id="editor"></div>
      <div class="res" id="results"></div>
    </div>`;
  const ua = $('#useAll'); if (ua) ua.onclick = () => { useMyBuilds(false); drawEditor(); };
  $('#resetAll').onclick = () => { restore(L.team, L.pristine); L.raw = null; drawEditor(); };
  drawEditor(); drawResults();
}

// ---------- editor ----------
function drawEditor() {
  const ed = $('#editor'); if (!ed) return;
  const t = L.team; const c = t.chars[L.sel];
  ed.innerHTML = `
    <div class="tabs" role="tablist">${t.chars.map((x, i) => `<button class="tab ${i === L.sel ? 'on' : ''}" data-el="${elementOf(x.key)}" data-i="${i}" role="tab">${icon('char', x.key)}${esc(shortName(x.key))}${charDirty(i) ? '<span class="dirty" title="Changed"></span>' : ''}</button>`).join('')}</div>
    ${L.raw != null ? `<div class="ed"><p class="warn">You're editing the raw config (Config tab), so the build editor is paused.</p><button class="btn small" id="backToEd">Discard raw edits and use the editor</button></div>` : charEditor(c)}
    <div class="ed" style="border-top:1px solid var(--line);padding-top:14px">
      <div class="lbl">Enemy &amp; simulation</div>
      <div class="grid3">
        <label class="field"><span>Enemy level</span><select class="input" id="eLvl">${[90, 95, 100, 103, 105].map((v) => `<option ${v === t.enemy.level ? 'selected' : ''}>${v}</option>`).join('')}${[90, 95, 100, 103, 105].includes(t.enemy.level) ? '' : `<option selected>${t.enemy.level}</option>`}</select></label>
        <label class="field"><span>Enemy resistance</span><select class="input" id="eRes">${[-0.2, 0, 0.1, 0.2, 0.3, 0.5, 0.7].map((v) => `<option value="${v}" ${Math.abs(v - t.enemy.resist) < 1e-9 ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}</select></label>
        <label class="field"><span>Iterations</span><select class="input" id="iters">${ITERS.map((v) => `<option ${v === L.iters ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
    </div>
    <div class="runbar">
      <button class="btn primary" id="run" ${L.running ? 'disabled' : ''}>${L.running ? 'Simulating…' : '▶ Simulate'}</button>
      ${L.running ? '<button class="btn small" id="stop">Stop</button>' : ''}
      <span class="status" id="runstat" style="flex:1;min-width:120px">${L.result ? '' : 'Runs the full rotation in your browser.'}</span>
      <div style="flex-basis:100%" class="progress"><i id="prog"></i></div>
    </div>`;
  $$('.tab', ed).forEach((b) => { b.onclick = () => { L.sel = +b.dataset.i; drawEditor(); }; });
  const back = $('#backToEd'); if (back) back.onclick = () => { L.raw = null; drawEditor(); if (L.tab === 'config') drawResults(); };
  $('#eLvl').onchange = (e) => { t.enemy.level = +e.target.value; };
  $('#eRes').onchange = (e) => { t.enemy.resist = +e.target.value; };
  $('#iters').onchange = (e) => { L.iters = +e.target.value; store.set('iters', L.iters); };
  $('#run').onclick = run;
  const stop = $('#stop'); if (stop) stop.onclick = () => { engine.cancel(); };
  if (L.raw == null) bindCharEditor(c);
}

function levelSelect(id, lv, max) {
  const opts = LEVELS.slice(); if (!opts.some(([a, b]) => a === lv && b === max)) opts.unshift([lv, max]);
  return `<select class="input" id="${id}">${opts.map(([a, b]) => `<option value="${a}/${b}" ${a === lv && b === max ? 'selected' : ''}>${a}/${b}</option>`).join('')}</select>`;
}

function charEditor(c) {
  const ci = info('char', c.key) || {};
  const weapons = Object.entries(GAME.weapons).filter(([k, w]) => !ci.weapon || w.type === ci.weapon)
    .sort((a, b) => (b[1].rarity - a[1].rarity) || a[1].name.localeCompare(b[1].name));
  if (!weapons.some(([k]) => k === c.weapon.name)) weapons.unshift([c.weapon.name, { name: nameOf('weapon', c.weapon.name), rarity: 0 }]);
  const setsList = Object.entries(GAME.sets).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const setKeys = Object.keys(c.sets).filter((k) => c.sets[k] > 0);
  const setA = setKeys[0] || ''; const two = setKeys.length > 1 || (c.sets[setA] || 0) < 4; const setB = setKeys[1] || '';
  const setOpts = (sel) => `<option value="">None</option>` + setsList.map(([k, s]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  const goodChar = L.roster ? L.roster[c.key] : null;
  const subsOk = c.editable;
  const tr = subsOk ? totalRolls(c.subs) : 0;
  return `<div class="ed">
    <div class="row" style="justify-content:space-between">
      <div class="lbl">${esc(nameOf('char', c.key))} · ${cap(ci.element || '')} ${ci.weapon ? '· ' + cap(ci.weapon) : ''}</div>
      <div class="row">${goodChar ? `<button class="btn small" id="useMine" title="Copy level, constellation, talents, weapon and artifacts from your scan">Use my ${esc(shortName(c.key))}</button>` : ''}
      ${charDirty(L.sel) ? '<button class="btn small ghost" id="resetChar">Reset</button>' : ''}</div>
    </div>
    <div class="grid2">
      <label class="field"><span>Level</span>${levelSelect('cLvl', c.level, c.maxLevel)}</label>
      <div class="field"><span>Constellation</span><div class="seg" id="cons">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button data-v="${n}" class="${n === c.cons ? 'on' : ''}">C${n}</button>`).join('')}</div></div>
    </div>
    <div class="grid3">${['Normal attack', 'Skill', 'Burst'].map((lab, i) => `<label class="field"><span>${lab}</span><select class="input" data-tal="${i}">${Array.from({ length: 10 }, (_, k) => k + 1).map((v) => `<option ${v === c.talents[i] ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="sec"><div class="lbl">Weapon</div>
      <div class="pick">${icon('weapon', c.weapon.name)}<select class="input" id="wName">${weapons.map(([k, w]) => `<option value="${k}" ${k === c.weapon.name ? 'selected' : ''}>${'★'.repeat(w.rarity || 0)} ${esc(w.name)}</option>`).join('')}</select></div>
      <div class="grid2"><div class="field"><span>Refinement</span><div class="seg" id="refine">${[1, 2, 3, 4, 5].map((n) => `<button data-v="${n}" class="${n === c.weapon.refine ? 'on' : ''}">R${n}</button>`).join('')}</div></div>
        <label class="field"><span>Weapon level</span>${levelSelect('wLvl', c.weapon.level, c.weapon.maxLevel)}</label></div>
    </div>
    <div class="sec"><div class="lbl">Artifact sets</div>
      <div class="pick">${setA ? icon('set', setA) : '<span class="ic ic-ph"></span>'}<select class="input" id="setA">${setOpts(setA)}</select>
        <select class="input" id="setMode" style="flex:none;width:92px"><option value="4" ${!two ? 'selected' : ''}>4-piece</option><option value="2" ${two ? 'selected' : ''}>2-piece</option></select></div>
      ${two ? `<div class="pick">${setB ? icon('set', setB) : '<span class="ic ic-ph"></span>'}<select class="input" id="setB">${setOpts(setB)}</select><span class="pill" style="width:92px;text-align:center">2-piece</span></div>` : ''}
    </div>
    ${subsOk ? `<div class="sec"><div class="lbl">Main stats</div>
      <div class="grid3">${['sands', 'goblet', 'circlet'].map((s) => `<label class="field"><span>${cap(s)}</span><select class="input" data-main="${s}">${MAIN_OPTIONS[s].map((k) => `<option value="${k}" ${k === c.mains[s] ? 'selected' : ''}>${STAT_LABEL[k]}</option>`).join('')}${MAIN_OPTIONS[s].includes(c.mains[s]) ? '' : `<option selected value="${c.mains[s]}">${STAT_LABEL[c.mains[s]] || c.mains[s]}</option>`}</select></label>`).join('')}</div>
    </div>
    <div class="sec"><div class="row" style="justify-content:space-between"><div class="lbl">Substat rolls</div><span class="note"><b>${round1(tr)}</b> rolls (KQM standard is 40)</span></div>
      <div class="subs">${SUB_ORDER.map((k) => `<div class="sub"><span class="k ${c.subs[k] > 2.01 ? 'hi' : ''}" title="${STAT_LABEL[k]}: one roll = ${subVal(k, 1)}">${STAT_SHORT[k]} <span class="faint">${subVal(k, c.subs[k])}</span></span>
        <button class="step-btn" data-sub="${k}" data-d="-1" aria-label="Remove a ${STAT_LABEL[k]} roll">−</button><span class="v">${round1(c.subs[k])}</span><button class="step-btn" data-sub="${k}" data-d="1" aria-label="Add a ${STAT_LABEL[k]} roll">+</button></div>`).join('')}</div>
      <div class="row"><button class="btn small" id="critOpt" ${L.result ? '' : 'disabled title="Run a simulation first: it needs the character\'s base crit from the sim"'}>Optimise crit split</button>
        <button class="btn small ghost" id="moveRoll" title="Move 2 rolls from the weakest stat this character uses to crit">Crit-focused preset</button></div>
    </div>` : `<p class="note">This config writes ${esc(nameOf('char', c.key))}'s stats in a custom way, so substats can only be changed in the Config tab.</p>`}
  </div>`;
}
const round1 = (x) => (Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1));
function subVal(k, rolls) {
  const v = SUB_UNIT[k] * rolls;
  return ['hp', 'atk', 'def', 'em'].includes(k) ? '+' + Math.round(v) : '+' + (v * 100).toFixed(1) + '%';
}

function bindCharEditor(c) {
  const ed = $('#editor');
  const redraw = () => drawEditor();
  const lv = (v) => v.split('/').map(Number);
  $('#cLvl').onchange = (e) => { [c.level, c.maxLevel] = lv(e.target.value); redraw(); };
  $$('#cons button').forEach((b) => { b.onclick = () => { c.cons = +b.dataset.v; redraw(); }; });
  $$('[data-tal]').forEach((s) => { s.onchange = () => { c.talents[+s.dataset.tal] = +s.value; redraw(); }; });
  $('#wName').onchange = (e) => { c.weapon.name = e.target.value; const w = GAME.weapons[c.weapon.name]; if (w && w.rarity >= 5) c.weapon.refine = 1; redraw(); };
  $$('#refine button').forEach((b) => { b.onclick = () => { c.weapon.refine = +b.dataset.v; redraw(); }; });
  $('#wLvl').onchange = (e) => { [c.weapon.level, c.weapon.maxLevel] = lv(e.target.value); redraw(); };
  const setSets = () => {
    const a = $('#setA').value; const mode = $('#setMode').value; const bEl = $('#setB'); const b = bEl ? bEl.value : '';
    c.sets = {};
    if (a) c.sets[a] = mode === '4' ? 4 : 2;
    if (mode === '2' && b && b !== a) c.sets[b] = 2;
    redraw();
  };
  $('#setA').onchange = setSets; $('#setMode').onchange = setSets; const sb = $('#setB'); if (sb) sb.onchange = setSets;
  if (c.editable) {
    $$('[data-main]').forEach((s) => { s.onchange = () => { c.mains[s.dataset.main] = s.value; c.dirtyStats = true; redraw(); }; });
    $$('[data-sub]').forEach((b) => {
      b.onclick = () => { const k = b.dataset.sub; c.subs[k] = Math.max(0, Math.round((c.subs[k] + +b.dataset.d) * 100) / 100); c.dirtyStats = true; redraw(); };
    });
    const co = $('#critOpt'); if (co) co.onclick = () => { optimiseCrit(c); redraw(); };
    const mr = $('#moveRoll'); if (mr) mr.onclick = () => { critPreset(c); redraw(); };
  }
  const um = $('#useMine'); if (um) um.onclick = () => {
    applyMine(c, L.roster[c.key]);
    toast(`Loaded your ${nameOf('char', c.key)}: Lv${c.level} C${c.cons}, ${nameOf('weapon', c.weapon.name)} R${c.weapon.refine}`);
    redraw();
  };
  const rc = $('#resetChar'); if (rc) rc.onclick = () => {
    const snap = JSON.parse(L.pristine).chars[L.sel];
    Object.assign(c, JSON.parse(JSON.stringify(snap))); clearMine(c); redraw();
  };
}

/* Best split of the character's crit rolls, using their non-artifact crit from the last sim's snapshot. */
function optimiseCrit(c) {
  const i = L.team.chars.indexOf(c);
  const det = L.result && L.result.character_details && L.result.character_details[i];
  if (!det || !det.snapshot) return toast('Run a simulation first.');
  const artCR = (det.stats[9] || 0), artCD = (det.stats[10] || 0);
  const baseCR = det.snapshot[9] - artCR, baseCD = det.snapshot[10] - artCD;
  const mainCR = c.mains.circlet === 'cr' ? MAIN_VALUE.cr : 0, mainCD = c.mains.circlet === 'cd' ? MAIN_VALUE.cd : 0;
  const R = c.subs.cr + c.subs.cd;
  let best = c.subs.cr, bestV = -1;
  for (let k = Math.min(2, R); k <= R - Math.min(2, R); k++) {
    const cr = Math.min(1, baseCR + mainCR + k * SUB_UNIT.cr); const cd = baseCD + mainCD + (R - k) * SUB_UNIT.cd;
    const v = 1 + cr * cd; if (v > bestV) { bestV = v; best = k; }
  }
  const before = 1 + Math.min(1, baseCR + mainCR + c.subs.cr * SUB_UNIT.cr) * (baseCD + mainCD + c.subs.cd * SUB_UNIT.cd);
  c.subs.cr = best; c.subs.cd = Math.round((R - best) * 100) / 100; c.dirtyStats = true;
  toast(`Crit split ${best} / ${round1(R - best)} rolls: crit multiplier ${before.toFixed(3)} → ${bestV.toFixed(3)} (before in-combat crit buffs)`);
}
function critPreset(c) {
  // move 2 liquid rolls from the most-invested non-crit stat into crit
  const cand = SUB_ORDER.filter((k) => k !== 'cr' && k !== 'cd' && c.subs[k] >= 4).sort((a, b) => c.subs[b] - c.subs[a]);
  if (!cand.length) return toast('No spare rolls outside crit (every other stat is at its 2 base rolls).');
  const k = cand[cand.length - 1];
  c.subs[k] -= 2; c.subs.cr += 1; c.subs.cd += 1; c.dirtyStats = true;
  toast(`Moved 2 rolls from ${STAT_LABEL[k]} to crit.`);
}

let toastT;
function toast(msg) {
  let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 4200);
}

// ---------- run ----------
async function run() {
  if (L.running) return;
  const me = L;
  const cfg = currentConfig();
  L.running = true; drawEditor();
  const stat = (s) => { const el = $('#runstat'); if (el) el.textContent = s; };
  const prog = (x) => { const el = $('#prog'); if (el) el.style.width = (x * 100).toFixed(1) + '%'; };
  try {
    stat('Checking the config…');
    await engine.validate(cfg);
    const t0 = performance.now();
    const res = await engine.run(cfg, L.iters, (done, total, part) => {
      if (me !== L) return;
      prog(done / total * 0.92);
      stat(`${done} / ${total} runs · ${engine.size} threads`);
      if (part) { L.result = part; L.partial = true; drawResults(); }
    });
    if (me !== L) return;
    L.partial = false;
    L.result = res; L.cfgRun = cfg; L.ms = performance.now() - t0;
    stat('Replaying one run for the hit-by-hit breakdown…'); prog(0.95);
    const seed = res.statistics && (res.statistics.p50_seed || res.statistics.min_seed);
    try { L.sample = digestSample(await engine.sample(cfg, seed || '1')); } catch (e) { L.sample = null; console.warn(e); }
    prog(1);
  } catch (e) {
    if (me !== L) return;
    if (e.message !== 'cancelled') { L.error = e.message; toast('Simulation failed: ' + e.message); }
  }
  if (me !== L) return;
  L.running = false;
  drawEditor(); drawResults();
  const el = $('#runstat'); if (el && L.result) el.textContent = `${L.result.statistics.iterations} runs in ${(L.ms / 1000).toFixed(1)}s`;
}

/* Turn the sample's event log into hits, actions and per-character field time. */
function digestSample(s) {
  const hits = []; const actions = [];
  (s.logs || []).forEach((e) => {
    if (e.event === 'calc') {
      const g = e.logs || {};
      hits.push({ f: e.frame, c: e.char_index, abil: g.abil || e.msg, base: g.base_dmg, bonus: g.bonus_dmg, cr: g.cr, cd: g.cd, crit: g.is_crit,
        def: g.def_mod, res: g.res_mod, react: g.reaction_type || '', amp: g.amp_mult_total || 0, react_dmg: g.react_mult || 0,
        avg: (g.amp_mult_total ? g.avg_crit_dmg_react : 0) || g.avg_crit_dmg, dmg: g.damage, ele: g.ele });
    } else if (e.event === 'action') {
      actions.push({ f: e.frame, c: e.char_index, a: (e.logs && e.logs.action) || e.msg });
    }
  });
  const end = Math.max(hits.length ? hits[hits.length - 1].f : 0, actions.length ? actions[actions.length - 1].f : 0) + 30;
  return { hits, actions, end, chars: (s.character_details || []).map((c) => c.name) };
}

// ---------- results ----------
function drawResults() {
  const box = $('#results'); if (!box) return;
  if (!L.result) {
    box.innerHTML = `<div class="panel empty-res"><div class="big">Ready to simulate</div>
      <p>Change any build on the left, then press <b>Simulate</b>. The submitted result for this team is <b>${fmt(L.entry.dps)} DPS</b>.</p>
      <p class="faint">The first run downloads the simulator once (about 45 MB). After that everything runs offline in your browser.</p></div>`;
    return;
  }
  const r = L.result; const S = r.statistics; const chars = L.team.chars;
  const total = S.dps.mean; const base = L.entry.dps;
  const delta = base ? total / base - 1 : 0;
  const cd = S.character_dps || [];
  const maxC = Math.max(...cd.map((x) => x.mean), 1);
  const fails = failedSummary(S);
  box.innerHTML = `
    <div class="panel headline">
      <div><div class="lbl">Team DPS ${L.partial ? '<span class="pill">updating…</span>' : ''}</div><div class="big">${full(total)}</div>
        <div class="muted">± ${fmt(S.dps.sd)} · range ${fmt(S.dps.min)}–${fmt(S.dps.max)}</div></div>
      <div title="The submitter's own result. gcsim gets regular kit and frame-data updates, so an older submission can differ by a few percent even with an identical config."><div class="lbl">vs submitted sim ⓘ</div><div class="big" style="font-size:28px">${fmt(base)}</div>
        <div class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${pct(Math.abs(delta))} ${Math.abs(delta) < 0.01 ? '(same within noise)' : ''}</div></div>
      <div><div class="lbl">Rotation</div><div class="big" style="font-size:28px">${(S.duration.mean).toFixed(1)}s</div>
        <div class="muted">${full(S.total_damage.mean)} total damage · ${S.iterations} runs</div></div>
    </div>
    ${fails ? `<div class="panel pad warn">⚠ ${fails}</div>` : ''}
    <div class="panel pad">
      <div class="row" style="justify-content:space-between;margin-bottom:12px"><div class="lbl">Damage share</div>
        <div class="row">${L.pinned ? '<button class="btn small ghost" id="unpin">Unpin</button>' : ''}<button class="btn small" id="pin" title="Keep this result to compare against your next change">${L.pinned ? 'Re-pin this result' : '📌 Pin to compare'}</button></div></div>
      <div class="contrib">${chars.map((c, i) => { const v = cd[i] ? cd[i].mean : 0; return `<div class="crow" data-el="${elementOf(c.key)}">${icon('char', c.key)}<div><b>${esc(nameOf('char', c.key))}</b><div class="faint" style="font-size:11px">C${c.cons} · ${esc(nameOf('weapon', c.weapon.name))} R${c.weapon.refine}</div></div>
        <div class="cb"><i style="width:${(100 * v / maxC).toFixed(1)}%"></i></div><div class="num"><b>${fmt(v)}</b><small>${pct(v / total)}</small></div></div>`; }).join('')}</div>
      <div class="eles" style="margin-top:14px">${Object.entries(S.element_dps || {}).filter(([, v]) => v.mean >= total * 0.001).sort((a, b) => b[1].mean - a[1].mean).map(([el, v]) => `<span class="chip" data-el="${el}" style="cursor:default"><span class="el-dot"></span>${cap(el)} ${fmt(v.mean)} <span class="faint">${pct(v.mean / total, 0)}</span></span>`).join('')}</div>
    </div>
    <div class="panel">
      <div class="rtabs" role="tablist">${[['hits', 'Hit breakdown'], ['timeline', 'Rotation'], ['sources', 'Damage sources'], ['compare', 'Compare'], ['config', 'Config']].map(([k, l]) => `<button class="rtab ${L.tab === k ? 'on' : ''}" data-t="${k}" role="tab">${l}</button>`).join('')}</div>
      <div id="rbody"></div>
    </div>`;
  $$('.rtab', box).forEach((b) => { b.onclick = () => { L.tab = b.dataset.t; drawResults(); }; });
  $('#pin').onclick = () => { L.pinned = { total, chars: chars.map((c, i) => ({ key: c.key, dps: cd[i] ? cd[i].mean : 0, label: `C${c.cons} ${nameOf('weapon', c.weapon.name)} R${c.weapon.refine}` })), at: Date.now() }; toast('Pinned. Change something and simulate again, then open Compare.'); drawResults(); };
  const up = $('#unpin'); if (up) up.onclick = () => { L.pinned = null; drawResults(); };
  const body = $('#rbody');
  if (L.tab === 'hits') body.innerHTML = hitsHtml();
  else if (L.tab === 'timeline') body.innerHTML = timelineHtml();
  else if (L.tab === 'sources') body.innerHTML = sourcesHtml(S);
  else if (L.tab === 'compare') body.innerHTML = compareHtml(total, cd);
  else body.innerHTML = configHtml();
  bindResultTab();
}

function failedSummary(S) {
  const out = [];
  (S.failed_actions || []).forEach((f, i) => {
    const c = L.team.chars[i]; if (!c) return;
    const parts = Object.entries(f).filter(([, v]) => v && v.mean >= 0.5).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v.mean.toFixed(1)}s`);
    if (parts.length) out.push(`${nameOf('char', c.key)}: ${parts.join(', ')}`);
  });
  const w = Object.keys(S.warnings || {}).filter((k) => S.warnings[k]);
  if (!out.length && !w.length) return '';
  return 'The rotation lost time waiting. ' + out.join(' · ') + (w.length ? ' · warnings: ' + w.join(', ') : '') + '. Builds with less Energy Recharge often cause this.';
}

function hitsHtml() {
  const s = L.sample;
  if (!s) return `<div class="pad muted">${L.partial || L.running ? 'The breakdown appears when the run finishes.' : 'No sample run available.'}</div>`;
  const chars = L.team.chars;
  const hc = L.hitChar;
  const hits = s.hits.filter((h) => hc < 0 || h.c === hc);
  const sumAvg = hits.reduce((a, h) => a + (h.avg || 0), 0), sumDmg = hits.reduce((a, h) => a + (h.dmg || 0), 0);
  const f2 = (x) => (x == null ? '–' : x.toFixed(2));
  return `<div class="pad" style="padding-bottom:6px"><div class="row">
      <button class="chip ${hc < 0 ? 'on' : ''}" data-hc="-1">Everyone</button>
      ${chars.map((c, i) => `<button class="chip ${hc === i ? 'on' : ''}" data-hc="${i}">${icon('char', c.key)}${esc(shortName(c.key))}</button>`).join('')}
    </div><p class="note" style="margin:8px 0 0">One representative run (median-damage seed), every hit. Damage = Base × (1 + DMG bonus) × crit × DEF × RES × reaction. "Average" is the crit-weighted expectation.</p></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Time</th><th>Character</th><th>Hit</th><th title="Talent multiplier × scaling stat, plus flat additions">Base</th><th title="Total DMG bonus">DMG bonus</th><th>Crit rate / DMG</th><th title="Defence multiplier">DEF ×</th><th title="Resistance multiplier">RES ×</th><th>Reaction</th><th>Average</th><th>This hit</th></tr></thead>
    <tbody>${hits.slice(0, 1500).map((h) => `<tr><td>${(h.f / 60).toFixed(2)}s</td><td>${esc(nameOf('char', chars[h.c] ? chars[h.c].key : s.chars[h.c]))}</td><td class="abil" title="${esc(h.abil)}">${esc(h.abil)}</td>
      <td>${full(h.base)}</td><td>+${pct(h.bonus || 0)}</td><td>${pct(Math.min(1, h.cr || 0), 0)} / ${pct(h.cd || 0, 0)}</td><td>${f2(h.def)}</td><td>${f2(h.res)}</td>
      <td>${h.react ? esc(h.react) + (h.amp ? ' ×' + h.amp.toFixed(2) : '') : ''}</td><td>${full(h.avg)}</td><td class="${h.crit ? 'crit' : ''}">${full(h.dmg)}${h.crit ? ' ✦' : ''}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="9">${hits.length} hits${hits.length > 1500 ? ' (first 1,500 shown)' : ''} in ${(s.end / 60).toFixed(1)}s</td><td>${full(sumAvg)}</td><td>${full(sumDmg)}</td></tr></tfoot></table></div>`;
}

function timelineHtml() {
  const s = L.sample;
  if (!s) return `<div class="pad muted">${L.running ? 'The rotation appears when the run finishes.' : 'No sample run available.'}</div>`;
  const PX = 28; const W = Math.ceil(s.end / 60 * PX) + 140; const chars = L.team.chars;
  const acts = s.actions;
  // field time: the active character changes with each action
  const fields = []; let cur = null;
  acts.forEach((a) => { if (!cur || cur.c !== a.c) { if (cur) cur.e = a.f; cur = { c: a.c, s: a.f, e: s.end }; fields.push(cur); } });
  const x = (f) => 120 + f / 60 * PX;
  const buckets = {}; let maxB = 1;
  s.hits.forEach((h) => { const b = Math.floor(h.f / 30); buckets[b] = (buckets[b] || 0) + (h.dmg || 0); maxB = Math.max(maxB, buckets[b]); });
  const ticks = []; for (let t = 0; t <= s.end / 60; t += 5) ticks.push(t);
  return `<div class="timeline"><div class="tl" style="width:${W}px">
    <div class="dmg-strip">${Object.keys(buckets).map((b) => `<i style="left:${x(b * 30)}px;height:${(100 * buckets[b] / maxB).toFixed(1)}%" title="${(b / 2).toFixed(1)}s: ${full(buckets[b])} damage"></i>`).join('')}</div>
    ${chars.map((c, i) => `<div class="tl-row" data-el="${elementOf(c.key)}"><div class="who">${icon('char', c.key)}${esc(shortName(c.key))}</div>
      ${fields.filter((f) => f.c === i).map((f) => `<span class="tl-field" style="left:${x(f.s)}px;width:${Math.max(2, (f.e - f.s) / 60 * PX)}px"></span>`).join('')}
      ${acts.map((a, j) => { if (a.c !== i) return ''; const nx = acts[j + 1] ? acts[j + 1].f : a.f + 20; const w = Math.max(6, Math.min(80, (nx - a.f) / 60 * PX - 1)); const lab = ACTION_LABEL[a.a] != null ? ACTION_LABEL[a.a] : a.a;
        return `<span class="tl-ev ${esc(a.a)}" style="left:${x(a.f)}px;width:${w}px" title="${(a.f / 60).toFixed(2)}s · ${esc(a.a)}">${(a.a === 'skill' || a.a === 'burst') ? lab : ''}</span>`; }).join('')}
    </div>`).join('')}
    <div class="tl-axis">${ticks.map((t) => `<span style="left:${x(t * 60)}px">${t}s</span>`).join('')}</div>
  </div></div>
  <div class="legend"><span><b>E</b> skill</span><span><b>Q</b> burst</span><span>thin bars: attacks</span><span>shaded: on field</span><span>top: damage every 0.5s</span></div>`;
}

function sourcesHtml(S) {
  const chars = L.team.chars;
  return `<div class="pad srcs">${(S.source_dps || []).map((src, i) => {
    const c = chars[i]; if (!c) return '';
    const list = Object.entries(src.sources || {}).map(([k, v]) => [k, v.mean]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const tot = list.reduce((a, x) => a + x[1], 0) || 1;
    return `<div data-el="${elementOf(c.key)}"><div class="row" style="margin-bottom:8px">${icon('char', c.key)}<b>${esc(nameOf('char', c.key))}</b><span class="faint">${fmt(tot)} DPS</span></div>
      <div class="src-list">${list.slice(0, 10).map(([k, v]) => `<div class="src"><span title="${esc(k)}">${esc(k)}</span><span style="text-align:right">${fmt(v)}</span><span class="b"><i style="width:${(100 * v / list[0][1]).toFixed(1)}%"></i></span></div>`).join('') || '<span class="faint">No damage</span>'}
      ${list.length > 10 ? `<span class="faint" style="font-size:12px">+ ${list.length - 10} smaller sources</span>` : ''}</div></div>`;
  }).join('')}</div>`;
}

function compareHtml(total, cd) {
  const p = L.pinned;
  if (!p) return `<div class="pad muted">Press <b>Pin to compare</b> on a result, change a build, simulate again, and the difference shows up here: per character and for the team.</div>`;
  const d = (a, b) => { const x = b ? a / b - 1 : 0; return `<span class="delta ${x >= 0 ? 'up' : 'down'}">${x >= 0 ? '+' : ''}${pct(x)}</span>`; };
  return `<div class="pad compare">
    <div class="crow2 lbl"><span></span><span>Pinned</span><span>Now</span><span>Change</span></div>
    <div class="crow2" style="font-weight:700"><span>Team</span><span>${full(p.total)}</span><span>${full(total)}</span>${d(total, p.total)}</div>
    ${L.team.chars.map((c, i) => { const pc = p.chars[i] || {}; const now = cd[i] ? cd[i].mean : 0; return `<div class="crow2"><span class="row" style="gap:6px">${icon('char', c.key)}${esc(shortName(c.key))}</span>
      <span>${full(pc.dps)}<div class="faint" style="font-size:11px">${esc(pc.label || '')}</div></span><span>${full(now)}<div class="faint" style="font-size:11px">C${c.cons} ${esc(nameOf('weapon', c.weapon.name))} R${c.weapon.refine}</div></span>${d(now, pc.dps)}</div>`; }).join('')}
    <p class="note">Differences under about 1% are within simulation noise at ${L.iters} runs.</p></div>`;
}

function configHtml() {
  const text = currentConfig();
  return `<div class="pad"><div class="row" style="justify-content:space-between;margin-bottom:8px">
      <span class="note">${L.raw != null ? 'Raw mode: this text is what gets simulated.' : 'Generated from the editor. Edit it to change the rotation itself.'}</span>
      <div class="row"><button class="btn small" id="copyCfg">Copy</button>${L.raw == null ? '<button class="btn small" id="rawEdit">Edit raw</button>' : '<button class="btn small" id="rawDone">Back to editor</button>'}</div></div>
    <textarea class="cfg" id="cfgText" spellcheck="false" ${L.raw == null ? 'readonly' : ''}>${esc(text)}</textarea>
    <p class="note">gcsim config language: <a href="https://docs.gcsim.app" target="_blank" rel="noopener">docs.gcsim.app</a></p></div>`;
}

function bindResultTab() {
  $$('[data-hc]').forEach((b) => { b.onclick = () => { L.hitChar = +b.dataset.hc; drawResults(); }; });
  const cp = $('#copyCfg'); if (cp) cp.onclick = () => { navigator.clipboard.writeText($('#cfgText').value).then(() => toast('Config copied.')); };
  const re = $('#rawEdit'); if (re) re.onclick = () => { L.raw = buildConfig(L.team); drawEditor(); drawResults(); };
  const rd = $('#rawDone'); if (rd) rd.onclick = () => { L.raw = null; drawEditor(); drawResults(); };
  const ta = $('#cfgText'); if (ta && L.raw != null) ta.oninput = () => { L.raw = ta.value; };
}
