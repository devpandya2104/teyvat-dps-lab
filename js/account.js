/* Account assistant: load scan → analyse account → personalised recommendations. */
import { GAME } from './game-data.js';
import { loadDemo } from './scan.js';
import { $, $$, esc, icon, nameOf, elementOf, fmt, full, pct, ago, store, cap, shortName } from './ui.js';
import { parseScan, saveScan, loadScan, clearScan, buildRoster, scanId, TIER_LABEL } from './scan.js';
import { analyze, upgradeGains, teamDetails, rolesOf, reactionOf, complexityOf, needsOf, costOf, REACTIONS } from './advisor.js';
import { teamById } from './db.js';
import { engine } from './engine.js';
import { STAT_LABEL } from './build.js';

const short = shortName;
const teamName = (keys) => keys.map(short).join(' · ');
let A = null; // page state

export function leaveAccount() { if (A && A.running) engine.cancel(); A = null; }

// ---------- scan loader (used on the home page and here) ----------
export function scanLoaderHtml(compact) {
  return `<div class="panel loader ${compact ? 'compact' : ''}" id="loader">
    <div class="loader-drop" id="drop" tabindex="0" role="button" aria-label="Choose your scan file">
      <div class="loader-ic">⇪</div>
      <div><b>Load your Irminsul scan</b><span>Drop the <code>.json</code> file here or <u>choose it</u>. It never leaves your browser.</span></div>
      <input type="file" id="scanFile" accept=".json,application/json" hidden>
    </div>
    <details class="paste"><summary>Copied it to the clipboard instead? Paste it here</summary>
      <textarea class="input" id="scanPaste" rows="4" placeholder='{"format":"GOOD", …}' spellcheck="false"></textarea>
      <button class="btn small" id="scanPasteGo">Load pasted scan</button></details>
    <p class="loader-help">New to Irminsul? <a href="#/guide">Follow the 3-minute setup guide →</a></p>
    ${compact ? '' : `<div class="demo-row"><span>No scan yet?</span><button class="btn small" id="demoBtn" type="button">Try a demo account</button><span class="faint">a made-up 26-character account</span></div>`}
    <p class="err" id="scanErr" hidden></p>
  </div>`;
}
export function bindScanLoader(onLoaded) {
  const drop = $('#drop'); const file = $('#scanFile'); const err = $('#scanErr');
  if (!drop) return;
  const fail = (m) => { err.hidden = false; err.textContent = m; };
  const take = (text) => {
    try { const scan = parseScan(text); saveScan(scan); err.hidden = true; onLoaded(scan); } catch (e) { fail(e.message); }
  };
  drop.onclick = () => file.click();
  drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
  file.onchange = () => { const f = file.files[0]; if (f) f.text().then(take); };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) f.text().then(take); };
  const demo = $('#demoBtn');
  if (demo) demo.onclick = async () => { demo.disabled = true; demo.textContent = 'Loading…'; try { onLoaded(await loadDemo()); } catch (e) { fail(e.message); demo.disabled = false; demo.textContent = 'Try a demo account'; } };
  $('#scanPasteGo').onclick = () => { const t = $('#scanPaste').value.trim(); if (t) take(t); else fail('Paste the copied export first.'); };
}

// ---------- page ----------
export function renderAccount(app) {
  const scan = loadScan();
  document.title = 'My account · Teyvat DPS Lab';
  if (!scan) {
    app.innerHTML = `<a class="back" href="#/">← Home</a>
      <div class="acc-empty">${stepper(0)}<h1>Your account assistant</h1>
      <p class="muted">Load your scan and it will work out the best teams you can actually build, how to play them, and what to build next.</p>
      ${scanLoaderHtml()}</div>`;
    bindScanLoader(() => renderAccount(app));
    return;
  }
  const roster = buildRoster(scan);
  const id = scanId(scan);
  const saved = store.get('analysis', null);
  A = { app, scan, roster, id, analysis: saved && saved.scanId === id ? saved : null, goal: store.get('goal', 'overall'), open: {}, running: false };
  draw();
}

function stepper(n) {
  const s = ['Load your scan', 'Analyse your account', 'Get your teams'];
  return `<ol class="stepper">${s.map((t, i) => `<li class="${i < n ? 'done' : i === n ? 'now' : ''}"><span>${i < n ? '✓' : i + 1}</span>${t}</li>`).join('')}</ol>`;
}

function draw() {
  const { app, scan, roster } = A;
  const list = Object.values(roster).filter((e) => !e.travelerCopy).sort((a, b) => b.score - a.score);
  const tiers = { built: 0, partial: 0, unbuilt: 0 }; list.forEach((e) => tiers[e.tier]++);
  const skipped = scan.characters.filter((c) => !Object.values(roster).some((e) => e.goodKey === c.key)).map((c) => c.key);
  app.innerHTML = `<a class="back" href="#/">← Home</a>
    ${stepper(A.analysis ? 3 : A.running ? 1 : 1)}
    <div class="acc-head">
      <div><div class="lbl">${scan.demo ? 'Demo account' : 'Your account'}</div><h1>${list.length} characters · ${tiers.built} built</h1>
        <div class="credit">Scan from ${esc(scan.source)} · loaded ${ago(scan.loadedAt)} · ${scan.totals.weapons} weapons · ${scan.totals.artifacts} artifacts${skipped.length ? ` · <span title="${esc(skipped.join(', '))}">${skipped.length} not in the simulator yet</span>` : ''}</div></div>
      <div class="row"><button class="btn small ghost" id="replace">Load a new scan</button><button class="btn small ghost" id="forget" title="Delete the scan and analysis from this browser">${scan.demo ? 'Leave demo' : 'Remove scan'}</button></div>
    </div>
    ${scan.demo ? `<div class="demo-note"><b>You're looking at a demo.</b> This account is made up, so you can see what the assistant does. <a href="#/guide">Scan your own account with Irminsul</a> (about 3 minutes), then use <b>Load a new scan</b> above.</div>` : ''}
    <div id="replaceBox" hidden>${scanLoaderHtml(true)}</div>
    <div id="main"></div>
    <details class="panel pad roster-box" ${A.analysis ? '' : 'open'}><summary><b>Your roster</b> <span class="faint">${tiers.built} built · ${tiers.partial} partly built · ${tiers.unbuilt} unbuilt</span></summary>
      <p class="note">"Built" means level, talents, weapon and five levelled artifacts are mostly done. It's a quick heuristic from the scan; the simulations below use your exact stats.</p>
      <div class="roster">${list.map(rosterTile).join('')}</div></details>`;
  $('#replace').onclick = () => { const b = $('#replaceBox'); b.hidden = !b.hidden; if (!b.hidden) bindScanLoader(() => renderAccount(app)); };
  $('#forget').onclick = () => { if (scan.demo || confirm('Remove your scan and analysis from this browser?')) { clearScan(); location.hash = '#/'; } };
  drawMain();
}

function rosterTile(e) {
  const needs = needsOf(e);
  return `<a class="rt t-${e.tier}" href="#/c/${encodeURIComponent(e.key)}" data-el="${e.element}" title="${esc(nameOf('char', e.key))}: ${TIER_LABEL[e.tier]}${needs.length ? ' · needs ' + esc(needs.join(', ')) : ''}">
    ${icon('char', e.key)}<span class="rt-n">${esc(short(e.key))}</span><span class="rt-m">Lv${e.level} · C${e.cons}</span><i class="rt-bar" style="width:${e.score}%"></i></a>`;
}

function drawMain() {
  const box = $('#main'); if (!box) return;
  if (A.running) { box.innerHTML = progressHtml(); return; }
  if (!A.analysis) {
    box.innerHTML = `<div class="panel analyse">
      <div><h2>Analyse your account</h2>
      <p>This finds every community-tested team you can build <b>from characters you own</b>, then simulates each one with <b>your exact builds</b>: levels, talents, weapons, artifacts and constellations. The strongest get extra runs to see their fully farmed potential and how they handle groups of enemies.</p>
      <ul class="ticks"><li>About a minute, using your CPU. Keep this tab open.</li><li>Your scan stays on this device. Only character names are sent to the KQM database to look up teams.</li></ul></div>
      <button class="btn primary big-btn" id="go">Analyse my account</button></div>`;
    $('#go').onclick = start;
    return;
  }
  box.innerHTML = resultsHtml();
  bindResults();
}

// ---------- analysis ----------
async function start() {
  A.running = true; A.prog = { stage: 'engine', label: 'Starting the simulator…', done: 0, total: 1 }; A.t0 = Date.now();
  draw();
  const me = A;
  try {
    const res = await analyze(A.roster, (p) => { if (me !== A) return; A.prog = p; const el = $('#prog'); if (el) el.outerHTML = progressHtml(); });
    if (me !== A) return;
    res.scanId = A.id; A.analysis = res; store.set('analysis', res);
  } catch (e) {
    if (me !== A) return;
    if (e.message !== 'cancelled') alert('The analysis stopped: ' + e.message);
  }
  A.running = false; draw();
}

function progressHtml() {
  const p = A.prog || {};
  const stages = [['fetch', 'Finding teams you can build'], ['sim', 'Simulating them with your builds'], ['deep', 'Testing potential and AoE']];
  const idx = stages.findIndex(([k]) => k === p.stage);
  const frac = p.total ? p.done / p.total : 0;
  const overall = idx < 0 ? 0.02 : (idx === 0 ? 0.08 * frac : idx === 1 ? 0.08 + 0.62 * frac : 0.7 + 0.3 * frac);
  return `<div class="panel analyse running" id="prog"><div style="flex:1">
    <h2>Analysing your account…</h2>
    <ol class="stages">${stages.map(([k, t], i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}">${i < idx ? '✓' : i === idx ? '<span class="spinner sm"></span>' : '○'} ${t}${i === idx && p.total > 1 ? ` <span class="faint">${p.done}/${p.total}</span>` : ''}</li>`).join('')}</ol>
    <div class="progress"><i style="width:${(overall * 100).toFixed(1)}%"></i></div>
    <p class="status">${esc(p.label || '')}</p></div>
    <button class="btn small" id="cancel" onclick="window.__cancelAnalysis && window.__cancelAnalysis()">Cancel</button></div>`;
}
window.__cancelAnalysis = () => { engine.cancel(); };

// ---------- scoring ----------
function enrich() {
  if (A.rich && A.rich.src === A.analysis) return A.rich;
  const R = A.roster;
  const teams = A.analysis.teams.map((t) => {
    const roles = rolesOf(t.mine);
    const pot = t.farmed ? Math.max(t.farmed.dps, t.mine.dps) : null;
    return Object.assign({}, t, {
      dps: t.mine.dps, pot, ready: pot ? t.mine.dps / pot : null, aoeDps: t.aoe ? t.aoe.dps : null,
      roles, main: roles.find((r) => r.main), react: reactionOf(t.mine), cx: complexityOf(t.mine),
      inv: t.order.reduce((a, k) => a + ((R[k] || {}).score || 0), 0) / t.order.length,
      cost: costOf(t.order, R), energy: t.mine.chars.filter((c) => c.energyWait >= 1).map((c) => ({ key: c.key, wait: c.energyWait, er: c.er })),
    });
  });
  const maxD = Math.max(...teams.map((t) => t.dps), 1);
  const aoeRatio = median(teams.filter((t) => t.aoeDps).map((t) => t.aoeDps / t.dps)) || 2.5;
  const maxA = Math.max(...teams.map((t) => t.aoeDps || t.dps * aoeRatio), 1);
  teams.forEach((t) => { t.overall = 0.7 * t.dps / maxD + 0.3 * (t.aoeDps || t.dps * aoeRatio * 0.95) / maxA; });
  A.rich = { src: A.analysis, teams, maxD };
  return A.rich;
}
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const GOALS = [
  ['overall', 'Best overall', 'Strongest against one boss and groups, with your current builds.'],
  ['lowinv', 'Low investment', 'Strong now, with the least extra farming.'],
  ['abyss', 'Spiral Abyss', 'Two teams with no shared characters, balanced for both halves.'],
  ['st', 'Single target', 'Highest damage against one strong enemy (bosses).'],
  ['aoe', 'AoE', 'Most total damage against three enemies at once.'],
  ['easy', 'Easiest to play', 'Fewest swaps and button presses for the damage.'],
  ['invested', 'Your built characters', 'Makes the most of the characters you’ve already invested in.'],
];

function ranked(goal, teams) {
  const by = (f) => teams.slice().sort((a, b) => f(b) - f(a));
  switch (goal) {
    // cheap to build: little farming left, and few 5★ characters it depends on
    case 'lowinv': return by((t) => t.dps * Math.pow(0.86, t.cost) * Math.pow(0.9, t.order.filter((k) => (GAME.chars[k] || {}).rarity === 5).length));
    case 'st': return by((t) => t.dps);
    case 'aoe': return by((t) => t.aoeDps || 0).filter((t) => t.aoeDps);
    // simplest first, among teams that still hit at least 45% of your best
    case 'easy': { const best = Math.max(...teams.map((t) => t.dps)); return teams.filter((t) => t.dps >= best * 0.45).sort((a, b) => a.cx.score - b.cx.score || b.dps - a.dps); }
    case 'invested': return by((t) => t.dps * Math.pow(t.inv / 100, 2));
    default: return by((t) => t.overall);
  }
}

function abyssPairs(teams) {
  const top = teams.slice().sort((a, b) => b.dps - a.dps).slice(0, 24);
  const pairs = [];
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
    const a = top[i], b = top[j]; if (a.order.some((k) => b.order.includes(k))) continue;
    // travelers share one account character
    if (a.order.some((k) => /^(aether|lumine)/.test(k)) && b.order.some((k) => /^(aether|lumine)/.test(k))) continue;
    pairs.push({ a, b, score: Math.min(a.dps, b.dps) * 0.7 + (a.dps + b.dps) / 2 * 0.3 });
  }
  return pairs.sort((x, y) => y.score - x.score).slice(0, 3);
}

function buildNext(teams) {
  const withPot = teams.filter((t) => t.pot);
  if (!withPot.length) return null;
  const best = Math.max(...teams.map((t) => t.dps));
  const maxPot = Math.max(...withPot.map((t) => t.pot));
  const cand = withPot.filter((t) => t.pot >= 0.7 * maxPot && t.ready < 0.92);
  if (!cand.length) return null;
  // biggest gap between what it does now and what it could do, favouring high ceilings
  const worth = (t) => (t.pot - t.dps) * Math.sqrt(t.pot / maxPot);
  const pick = cand.sort((a, b) => worth(b) - worth(a))[0];
  return Object.assign({ bestNow: best }, pick);
}

// ---------- results ----------
function resultsHtml() {
  const { teams } = enrich();
  if (!teams.length) return `<div class="panel pad"><p>No community team could be simulated with your characters yet. This happens when most of your characters are new and not yet in the simulator, or the KQM database has no team made only of characters you own.</p><button class="btn" id="again">Analyse again</button></div>`;
  const next = buildNext(teams);
  const g = GOALS.find((x) => x[0] === A.goal) || GOALS[0];
  let body;
  if (g[0] === 'abyss') {
    const pairs = abyssPairs(teams);
    body = pairs.length ? pairs.map((p, i) => `<div class="pair"><div class="pair-h"><b>Option ${i + 1}</b><span class="faint">weaker half ${fmt(Math.min(p.a.dps, p.b.dps))} DPS</span></div>
      <div class="pair-l">First half</div>${teamCard(p.a, null, 'abyss')}<div class="pair-l">Second half</div>${teamCard(p.b, null, 'abyss')}</div>`).join('')
      : '<p class="muted pad">You need eight different characters across two good teams. Build a few more characters and analyse again.</p>';
  } else {
    const list = ranked(g[0], teams).slice(0, 5);
    body = list.length ? list.map((t, i) => teamCard(t, i + 1, g[0])).join('') : '<p class="muted pad">Not enough data for this goal yet.</p>';
  }
  return `
    ${next ? nextHtml(next) : ''}
    <div class="goal-head"><h2>Your best teams</h2><span class="faint">Ranked from ${teams.length} line-ups simulated with your builds · ${ago(A.analysis.at)} · <a href="#" id="again">analyse again</a></span></div>
    <div class="goals" role="tablist">${GOALS.map(([k, l]) => `<button class="goal ${k === g[0] ? 'on' : ''}" data-g="${k}" role="tab">${l}</button>`).join('')}</div>
    <p class="goal-desc">${esc(g[2])}</p>
    <div class="recs">${body}</div>
    ${worthHtml(teams)}
    ${nearHtml()}`;
}

function nextHtml(t) {
  const gain = t.pot / t.bestNow - 1;
  const weak = t.order.filter((k) => needsOf(A.roster[k]).length);
  return `<div class="panel next" data-el="${elementOf(t.main.key)}">
    <div class="next-l"><div class="lbl">What I'd build next</div>
      <h2>${teamName(t.order)}</h2>
      <p>Fully built with the characters and weapons you already have, this team reaches about <b>${fmt(t.pot)} DPS</b>${gain > 0.02 ? `, <b>${pct(gain, 0)} more</b> than your strongest team today` : ''}. Right now your builds get <b>${pct(t.ready, 0)}</b> of that, so it's the biggest gain on your account for the effort.</p>
      ${weak.length ? `<p class="muted">Work needed: ${weak.map((k) => `<b>${esc(short(k))}</b> (${esc(needsOf(A.roster[k]).join(', '))})`).join(' · ')}</p>` : '<p class="muted">Every member is levelled; the gap is in artifact quality, main stats or Energy Recharge.</p>'}
      <button class="btn primary" data-open="${t.key}" data-auto="gains">Show me exactly what to farm</button></div>
    <div class="next-r">${t.order.map((k) => `<span class="mini-char big" data-el="${elementOf(k)}">${icon('char', k)}<span class="cons">C${(A.roster[k] || {}).cons || 0}</span></span>`).join('')}</div>
  </div>`;
}

function teamCard(t, rank, goal) {
  const open = A.open[t.key];
  const why = whyLines(t, goal);
  const comm = t.community;
  return `<div class="panel rec ${open ? 'open' : ''}" id="rec-${cssId(t.key)}">
    <div class="rec-top">
      ${rank ? `<span class="rank">${rank}</span>` : ''}
      <div class="rec-team">${t.order.map((k) => { const r = t.roles.find((x) => x.key === k) || {}; const e = A.roster[k] || {}; return `<div class="rm" data-el="${elementOf(k)}" title="${esc(nameOf('char', k))}: ${esc(r.role || '')}">
        <span class="mini-char ${r.main ? 'main' : ''}">${icon('char', k)}<span class="cons">C${e.cons || 0}</span></span><span class="rm-n">${esc(short(k))}</span><span class="rm-r">${esc(r.role || '')}</span><i class="tier t-${e.tier}"></i></div>`; }).join('')}</div>
      <div class="rec-nums">
        <div><span class="lbl">Your DPS</span><b class="big-n">${fmt(t.dps)}</b></div>
        ${t.pot ? `<div><span class="lbl">Fully built</span><b>${fmt(t.pot)}</b><span class="ready"><i style="width:${Math.min(100, t.ready * 100).toFixed(0)}%"></i></span><span class="faint">${pct(t.ready, 0)} there</span></div>` : ''}
        ${t.aoeDps ? `<div><span class="lbl">3 enemies</span><b>${fmt(t.aoeDps)}</b></div>` : ''}
        <div><span class="lbl">Difficulty</span><b class="cx cx-${t.cx.label.toLowerCase()}">${t.cx.label}</b></div>
      </div>
    </div>
    <div class="rec-tags">${t.react.slice(0, 3).map((r) => `<span class="pill react">${esc((REACTIONS[r.key] || [cap(r.key)])[0])}</span>`).join('')}
      ${t.energy.length ? `<span class="pill bad">Energy shortfall</span>` : '<span class="pill okp">Energy OK</span>'}
      ${t.cost === 0 ? '<span class="pill okp">Fully built</span>' : ''}<span class="faint">Community: ${fmt(comm)} DPS${t.consExcess ? ` with more constellations` : ''}</span></div>
    <ul class="why">${why.map((w) => `<li>${w}</li>`).join('')}</ul>
    <div class="rec-actions"><button class="btn small" data-open="${t.key}">${open ? 'Hide details' : 'How to play & build it'}</button>
      <a class="btn small ghost" href="#/lab/${encodeURIComponent(t.configId)}/mine">Open in the lab with my builds</a></div>
    ${open ? `<div class="rec-detail" id="det-${cssId(t.key)}">${detailHtml(t)}</div>` : ''}
  </div>`;
}
const cssId = (k) => k.replace(/[^a-z0-9]/g, '_');

function whyLines(t, goal) {
  const out = []; const m = t.main;
  out.push(`<b>${esc(short(m.key))}</b> is the main damage dealer: ${pct(m.share, 0)} of the team's damage${m.field >= 0.35 ? `, on the field ${pct(m.field, 0)} of the time` : ', mostly from off-field'}.`);
  const sup = t.roles.filter((r) => !r.main);
  const offDps = sup.filter((r) => r.share >= 0.07);
  if (offDps.length) out.push(`${offDps.map((r) => `<b>${esc(short(r.key))}</b> (${pct(r.share, 0)})`).join(' and ')} add${offDps.length === 1 ? 's' : ''} damage ${offDps.every((r) => r.field < 0.35) ? 'from off-field' : 'alongside'}; ${sup.filter((r) => r.share < 0.07).map((r) => `<b>${esc(short(r.key))}</b>`).join(' and ') || 'nobody'} ${sup.filter((r) => r.share < 0.07).length > 1 ? 'are' : 'is'} there to buff, heal or enable reactions.`);
  else out.push(`${sup.map((r) => `<b>${esc(short(r.key))}</b>`).join(', ')} support ${esc(short(m.key))} with buffs, healing or reactions.`);
  if (t.react.length) { const r = t.react[0]; const R = REACTIONS[r.key]; out.push(`Built around <b>${R ? R[0] : cap(r.key)}</b> (${Math.round(r.per)} per minute)${R ? `: ${esc(R[1])}` : '.'}`); }
  if (t.energy.length) out.push(`<span class="warn-t">${t.energy.map((e) => `<b>${esc(short(e.key))}</b> waits ${e.wait.toFixed(1)}s for Energy${e.er ? ` (has ${pct(e.er, 0)} ER)` : ''}`).join('; ')} over a ${Math.round(t.mine.duration)}s fight. More Energy Recharge on them is the cheapest DPS gain here.</span>`);
  if (goal === 'lowinv') { const five = t.order.filter((k) => (GAME.chars[k] || {}).rarity === 5).length; out.push(`${4 - five} of 4 are 4★ characters.`); }
  if (goal === 'lowinv') out.push(t.cost ? `Still needs: ${t.order.filter((k) => needsOf(A.roster[k]).length).map((k) => `${esc(short(k))} (${esc(needsOf(A.roster[k]).join(', '))})`).join('; ')}.` : 'Every member is already built.');
  if (goal === 'easy') out.push(`About ${Math.round(t.cx.swapsPerMin)} swaps and ${Math.round(t.cx.pressesPerMin)} skill/burst presses per minute.`);
  if (goal === 'invested') out.push(`Average investment of its members: ${Math.round(t.inv)}/100.`);
  if (goal === 'aoe' && t.aoeDps) out.push(`Against three enemies it deals ${(t.aoeDps / t.dps).toFixed(1)}× its single-target damage.`);
  return out;
}

// ---------- details (lazy) ----------
function detailHtml(t) {
  const d = (A.details || {})[t.key]; const g = (A.gains || {})[t.key];
  const subs = substitutions(t);
  return `<div class="det-grid">
    <section><h4>How it plays</h4>${d ? (d.error ? `<p class="err">${esc(d.error)}</p>` : rotationHtml(t, d)) : `<p class="faint"><span class="spinner sm"></span> Replaying one run…</p>`}</section>
    <section><h4>Who does what</h4>${d && !d.error ? supportHtml(t, d) : rolesHtml(t)}</section>
    <section class="full"><h4>What to build first</h4>${g ? (g.error ? `<p class="err">${esc(g.error)}</p>` : gainsHtml(t, g)) : g === undefined && (A.gainsRunning === t.key) ? `<p class="faint"><span class="spinner sm"></span> Testing each upgrade (about 8 short simulations)…</p>` : `<p class="note">Simulates fully building each member on their own, to find which upgrade adds the most team DPS.</p><button class="btn small" data-gains="${t.key}">Work out build priorities</button>`}</section>
    <section><h4>Swaps from your roster</h4>${subs.length ? `<ul class="subs-l">${subs.map((s) => `<li><b>${esc(short(s.out))}</b> → <b>${esc(short(s.in))}</b> <span class="faint">${s.mine ? `your DPS ${fmt(s.mine)} (${s.mine >= t.dps ? '+' : ''}${pct(s.mine / t.dps - 1, 0)})` : `community ${fmt(s.community)}`}</span></li>`).join('')}</ul>` : '<p class="faint">No tested swaps using characters you own.</p>'}</section>
  </div>`;
}

function rolesHtml(t) {
  return `<ul class="roles">${t.roles.map((r) => `<li data-el="${elementOf(r.key)}">${icon('char', r.key)}<b>${esc(short(r.key))}</b> ${esc(r.role)} <span class="faint">${pct(r.share, 0)} dmg · ${pct(r.field, 0)} on field</span></li>`).join('')}</ul>`;
}

const BUFF_WORDS = { field: 'burst field ATK bonus', quill: 'Icy Quills', 'burst damage buff': 'burst DMG bonus' };
const prettyBuff = (k) => { const s = prettyBuff0(k); return BUFF_WORDS[s] || s; };
const prettyBuff0 = (k) => k.replace(/^[a-z]+-/, '').replace(/[-_]/g, ' ').replace(/\bc(\d)\b/, 'C$1').replace(/\ba(\d)\b/, 'passive $1').replace(/%/g, '');
function supportHtml(t, d) {
  const items = t.order.map((k, i) => {
    const bits = [];
    const b = d.buffs[i]; if (b && b.length) bits.push(`buffs ${esc(short(t.main.key))}: ${b.slice(0, 4).map((x) => esc(prettyBuff(x))).join(', ')}`);
    const s = d.shred[i]; if (s && s.length) bits.push(`lowers enemy RES (${s.slice(0, 2).map((x) => esc(prettyBuff(x))).join(', ')})`);
    if (d.heal[i]) bits.push(`heals ${fmt(d.heal[i] / (d.duration || 1))} HP/s`);
    const r = t.roles.find((x) => x.key === k);
    return `<li data-el="${elementOf(k)}">${icon('char', k)}<div><b>${esc(short(k))}</b> <span class="faint">${esc(r.role)} · ${pct(r.share, 0)} dmg</span>${bits.length ? `<div class="note">${bits.join(' · ')}</div>` : ''}</div></li>`;
  });
  return `<ul class="roles">${items.join('')}</ul>`;
}

function rotationHtml(t, d) {
  if (!d.rotation.length) return '<p class="faint">No rotation data.</p>';
  return `<p class="note">The opening of one simulated rotation (E = skill, Q = burst, N = normal attacks, CA = charged attack):</p>
    <div class="rot">${d.rotation.slice(0, 16).map((s) => `<span class="rot-s" data-el="${elementOf(s.key)}">${icon('char', s.key)}<b>${esc(short(s.key))}</b> ${esc(s.text)}</span>`).join('<span class="rot-a">→</span>')}</div>
    <p class="note">${t.cx.label} to play: about ${Math.round(t.cx.swapsPerMin)} swaps per minute. The full rotation is in the lab's Rotation tab.</p>`;
}

/* ---------- what to build first ---------- */
let MATS = null; // talent costs + material info, loaded with the first upgrade test
async function loadMats() {
  if (MATS) return MATS;
  try { const r = await fetch('data/talent-mats.json'); MATS = r.ok ? await r.json() : { chars: {}, mats: {} }; } catch (e) { MATS = { chars: {}, mats: {} }; }
  return MATS;
}
const TAL = ['Normal Attack', 'Skill', 'Burst']; const TAL_S = ['NA', 'E', 'Q'];
const SLOT_LABEL = { sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' };
const DAY = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' };
const statName = (k) => STAT_LABEL[k] || k;
const kdps = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n));
const matIcon = (k) => `<img class="ic ic-mat" src="assets/mat/${encodeURIComponent(k)}.png" alt="" loading="lazy" decoding="async">`;
const critValue = (subs) => ((subs.cr || 0) * 0.0331 * 2 + (subs.cd || 0) * 0.0662) * 100;

/* Talent materials from the current levels to the target, with what the scan says you own. */
function talentNeeds(e, tg) {
  const costs = (MATS && MATS.chars[e.goodKey]) || null; if (!costs) return null;
  const need = {};
  ['auto', 'skill', 'burst'].forEach((slot, i) => {
    for (let lv = (e.talents[i] || 1) + 1; lv <= (tg.talents[i] || 0); lv++) {
      Object.entries((costs[slot] || {})[lv] || {}).forEach(([m, n]) => { need[m] = (need[m] || 0) + n; });
    }
  });
  const inv = (A.scan.materials) || null;
  // books craft 3 → 1, so spare lower-tier books cover higher tiers
  const bySeries = {};
  Object.keys(need).forEach((m) => { const mi = MATS.mats[m]; if (mi && mi.series) bySeries[mi.series] = true; });
  const covered = {};
  if (inv) {
    Object.keys(bySeries).forEach((series) => {
      let carry = 0;
      ['teach', 'guide', 'phil'].forEach((kind) => {
        const m = Object.keys(MATS.mats).find((x) => MATS.mats[x].series === series && MATS.mats[x].kind === kind);
        const have = (inv[m] || 0) + carry; const n = need[m] || 0;
        covered[m] = have >= n; carry = Math.floor(Math.max(0, have - n) / 3);
      });
    });
    Object.keys(need).forEach((m) => { if (!(m in covered)) covered[m] = (inv[m] || 0) >= need[m]; });
  }
  const order = { teach: 0, guide: 1, phil: 2, boss: 3, crown: 4 };
  const list = Object.entries(need).map(([m, n]) => ({ m, n, have: inv ? inv[m] || 0 : null, ok: inv ? covered[m] : null, info: MATS.mats[m] || { name: m, kind: '' } }))
    .sort((a, b) => (order[a.info.kind] ?? 9) - (order[b.info.kind] ?? 9));
  const book = list.find((x) => x.info.domain);
  return { list, domain: book ? book.info.domain : null, days: book ? book.info.days : null, inv: !!inv };
}

function setLine(sets) {
  const on = Object.entries(sets || {}).filter(([, n]) => n >= 2);
  if (!on.length) return '<span class="faint">no set bonus</span>';
  return on.map(([k, n]) => `<span class="gp-set">${icon('set', k)}${Math.min(4, n)}pc ${esc(nameOf('set', k))}</span>`).join(' + ');
}

function gainsHtml(t, g) {
  const best = Math.max(0.01, ...g.gains.map((x) => x.gain));
  const items = g.gains.map((x, rank) => {
    const e = A.roster[x.key] || {}; const ok = x.gain > 0.005;
    // only suggest Normal Attack levels for characters who actually attack in this team's rotation
    const sim = ((t.mine || {}).chars || []).find((c) => c.key === x.key);
    const naPerMin = sim ? ['attack', 'charge', 'aim', 'plunge', 'low_plunge', 'high_plunge'].reduce((a, k) => a + ((sim.actions || {})[k] || 0), 0) / ((t.mine.duration || 60) / 60) : 99;
    const naSkip = naPerMin < 10;
    const tg = Object.assign({}, x.target, { talents: x.target.talents.map((v, i) => (i === 0 && naSkip ? Math.min(v, e.talents[0] || 1) : v)) });
    if (!ok) return `<li class="gp gp-done">${icon('char', x.key)}<b>${esc(short(x.key))}</b><span class="faint">already pulls their weight here: fully building them adds nothing measurable.</span></li>`;
    const head = `<div class="gp-head">${icon('char', x.key, 'gp-face')}
      <div class="gp-who"><b>${esc(nameOf('char', x.key))}</b><span class="faint">C${e.cons} · Lv${e.level} · ${TIER_LABEL[e.tier] || ''}</span></div>
      <div class="gp-gain"><b>+${pct(x.gain, 1)}</b><span class="faint">team ${kdps(g.base)} → ${kdps(x.dps)}</span><i style="width:${Math.max(4, (x.gain / best) * 100)}%"></i></div></div>`;
    // where the gain comes from
    let split = '';
    if (x.levels != null) {
      const lv = Math.max(0, Math.min(x.gain, x.levels)); const art = Math.max(0, x.gain - lv);
      const tot = lv + art || 1;
      split = `<div class="gp-split"><div class="gp-split-bar"><i class="lv" style="width:${(lv / tot) * 100}%"></i><i class="art" style="width:${(art / tot) * 100}%"></i></div>
        <div class="gp-split-k"><span><i class="lv"></i>Levels &amp; talents <b>+${pct(lv, 0)}</b></span><span><i class="art"></i>Artifacts <b>+${pct(art, 0)}</b></span>
        <span class="faint">${lv >= art ? 'Start with levels and talents: cheaper and bigger.' : 'Artifacts are the bigger gain here.'}</span></div></div>`;
    }
    // checklist
    const tiles = [];
    const lvDone = e.level >= tg.level;
    tiles.push(`<div class="gp-t ${lvDone ? 'done' : ''}"><div class="gp-l">Level</div><div class="gp-v">${lvDone ? `✓ ${e.level}` : `${e.level} <span class="arr">→</span> <b>${tg.level}</b>`}</div></div>`);
    tiles.push(`<div class="gp-t ${tg.talents.every((v, i) => (e.talents[i] || 0) >= v) ? 'done' : ''}"><div class="gp-l">Talents</div><div class="gp-v gp-tal">${tg.talents.map((v, i) => {
      const cur = e.talents[i] || 1; const done = cur >= v;
      if (i === 0 && naSkip && done) return `<span class="skip" title="Barely used in this rotation (${Math.round(naPerMin)} per minute)"><em>${TAL_S[i]}</em>${cur} · skip</span>`;
      return `<span class="${done ? 'done' : ''}" title="${TAL[i]}"><em>${TAL_S[i]}</em>${done ? `✓ ${cur}` : `${cur}<span class="arr">→</span><b>${v}</b>`}</span>`;
    }).join('')}</div></div>`);
    if (e.weapon) {
      const wDone = e.weapon.level >= 90;
      tiles.push(`<div class="gp-t ${wDone ? 'done' : ''}"><div class="gp-l">Weapon</div><div class="gp-v gp-w">${icon('weapon', e.weapon.key)}<span><b>${esc(e.weapon.name)}</b> R${e.weapon.refine}<br>${wDone ? '✓ Lv90' : `Lv${e.weapon.level} <span class="arr">→</span> <b>90</b>`}</span></div></div>`);
    }
    // artifacts
    const curSets = Object.keys(e.sets || {}).filter((k) => e.sets[k] >= 2).sort().join();
    const tgSets = Object.keys(tg.sets || {}).filter((k) => tg.sets[k] >= 2).sort().join();
    const setOk = curSets === tgSets || Object.keys(tg.sets || {}).every((k) => (tg.sets[k] < 2) || (e.sets || {})[k] >= Math.min(4, tg.sets[k]));
    const mains = ['sands', 'goblet', 'circlet'].map((slot) => {
      const want = (tg.mains || {})[slot]; const have = ((e.mains || {})[slot] || [])[0];
      if (!want) return '';
      const okm = have === want;
      return `<span class="gp-main ${okm ? 'ok' : 'no'}"><em>${SLOT_LABEL[slot]}</em>${okm ? `✓ ${esc(statName(want))}` : `${have ? `<s>${esc(statName(have))}</s> ` : '<s>none</s> '}<b>${esc(statName(want))}</b>`}</span>`;
    }).join('');
    const cvNow = e.cv || 0; const cvWant = tg.subs ? critValue(tg.subs) : 0;
    tiles.push(`<div class="gp-t wide ${setOk ? '' : ''}"><div class="gp-l">Artifacts <span class="faint">(${e.pieces || 0}/5 equipped)</span></div>
      <div class="gp-v gp-art"><div class="gp-sets"><span class="gp-tag">${setOk ? '✓ Set' : 'Now'}</span>${setLine(e.sets)}</div>
      ${setOk ? '' : `<div class="gp-sets"><span class="gp-tag want">Farm</span>${setLine(tg.sets)}</div>`}
      <div class="gp-mains">${mains}</div>
      ${cvWant ? `<div class="gp-cv"><span>Crit Value</span><div class="gp-cvbar"><i style="width:${Math.min(100, (cvNow / Math.max(cvWant, cvNow, 1)) * 100)}%"></i><u style="left:${Math.min(100, (cvWant / Math.max(cvWant, cvNow, 1)) * 100)}%"></u></div><b>${Math.round(cvNow)}</b><span class="faint">of ~${Math.round(cvWant)} target</span></div>` : ''}</div></div>`);
    // materials
    const mats = talentNeeds(e, tg);
    let matsHtml = '';
    if (mats && mats.list.length) {
      matsHtml = `<div class="gp-mats"><div class="gp-l">Talent materials${mats.inv ? '' : ' <span class="faint">(load your scan again to see what you already own)</span>'}</div>
        <div class="gp-matlist">${mats.list.map((x) => `<span class="gp-mat ${x.ok === true ? 'ok' : x.ok === false ? 'no' : ''}" title="${esc(x.info.name)}">${matIcon(x.m)}<b>×${x.n}</b>${x.have != null ? `<small>${x.ok ? '✓' : 'have ' + x.have}</small>` : ''}</span>`).join('')}</div>
        ${mats.domain ? `<div class="faint gp-dom">Books: <b>${esc(mats.domain)}</b> on ${mats.days.map((d) => DAY[d] || d).join(' / ')} · weekly boss and Crown as shown · plus enemy drops and Mora</div>` : ''}</div>`;
    }
    return `<li class="gp ${rank === 0 ? 'gp-top' : ''}"><span class="gp-rank">${rank + 1}</span>${head}${split}<div class="gp-grid">${tiles.join('')}</div>${matsHtml}</li>`;
  });
  return `<ol class="gplist">${items.join('')}</ol>
    <p class="note">Each card builds only that character to the team's community standard (level 90, the config's talents up to 9, its KQM-standard artifacts) and keeps everyone else as you have them. "Levels &amp; talents" keeps your current artifacts.</p>`;
}

function substitutions(t) {
  const out = []; const mineMap = {}; A.analysis.teams.forEach((x) => { mineMap[x.key] = x.mine.dps; });
  (A.analysis.others || []).forEach((o) => {
    const common = o.chars.filter((k) => t.order.includes(k)); if (common.length !== 3) return;
    const outK = t.order.find((k) => !o.chars.includes(k)); const inK = o.chars.find((k) => !t.order.includes(k));
    out.push({ out: outK, in: inK, mine: mineMap[o.key] || null, community: o.community });
  });
  return out.filter((s) => !s.mine || s.mine >= t.dps * 0.25).sort((a, b) => (b.mine || 0) - (a.mine || 0) || b.community - a.community).slice(0, 5);
}

async function loadDetails(t, auto) {
  A.details = A.details || {}; A.gains = A.gains || {};
  const me = A;
  if (!A.details[t.key]) {
    try {
      const e = await teamById(t.configId);
      A.details[t.key] = await teamDetails(e.config, A.roster, t.order, t.order.indexOf(t.main.key));
    } catch (err) { A.details[t.key] = { error: 'Could not replay this team: ' + err.message }; }
    if (me !== A) return; refreshCard(t);
  }
  if (auto === 'gains' && !A.gains[t.key]) runGains(t);
}
async function runGains(t) {
  const me = A; A.gainsRunning = t.key; refreshCard(t);
  try { const e = await teamById(t.configId); const [gains] = await Promise.all([upgradeGains(e.config, A.roster), loadMats()]); A.gains[t.key] = gains; }
  catch (err) { A.gains[t.key] = { error: err.message === 'cancelled' ? 'Cancelled.' : 'Could not test upgrades: ' + err.message }; }
  if (me !== A) return; A.gainsRunning = null; refreshCard(t);
}
function refreshCard(t) {
  const el = $('#rec-' + cssId(t.key)); if (!el) return;
  const rank = el.querySelector('.rank'); const tmp = document.createElement('div');
  tmp.innerHTML = teamCard(t, rank ? +rank.textContent : null, A.goal); el.replaceWith(tmp.firstElementChild); bindResults();
}

function worthHtml(teams) {
  const top = teams.slice().sort((a, b) => (b.pot || b.dps) - (a.pot || a.dps)).slice(0, 10);
  const count = {};
  top.forEach((t) => t.order.forEach((k) => { const e = A.roster[k]; if (e && e.tier !== 'built') { count[k] = count[k] || { k, n: 0, best: t }; count[k].n++; } }));
  const list = Object.values(count).sort((a, b) => b.n - a.n).slice(0, 6);
  if (!list.length) return '';
  return `<div class="panel pad worth"><h3>Characters worth building</h3><p class="note">Not fully built yet, but they show up in your strongest teams.</p>
    <div class="worth-l">${list.map((x) => { const e = A.roster[x.k]; return `<div class="wc" data-el="${elementOf(x.k)}">${icon('char', x.k)}<div><b>${esc(nameOf('char', x.k))}</b> <span class="faint">in ${x.n} of your top 10 teams</span><div class="note">${esc(needsOf(e).join(', ') || 'artifact quality')}</div></div></div>`; }).join('')}</div></div>`;
}

function nearHtml() {
  const near = (A.analysis.near || []).slice(0, 6);
  if (!near.length) return '';
  return `<details class="panel pad near"><summary><b>One character away</b> <span class="faint">strong community teams you could run with one more character</span></summary>
    <div class="near-l">${near.map((n) => `<a class="near-c" href="#/lab/${encodeURIComponent(n.id)}">${n.chars.map((k) => `<span class="mini-char ${k === n.missing ? 'missing' : ''}" data-el="${elementOf(k)}" title="${esc(nameOf('char', k))}">${icon('char', k)}</span>`).join('')}<span>needs <b>${esc(nameOf('char', n.missing))}</b><br><span class="faint">community ${fmt(n.dps)} DPS</span></span></a>`).join('')}</div></details>`;
}

function bindResults() {
  $$('[data-g]').forEach((b) => { b.onclick = () => { A.goal = b.dataset.g; store.set('goal', A.goal); drawMain(); }; });
  const again = $('#again'); if (again) again.onclick = (e) => { e.preventDefault(); A.analysis = null; A.rich = null; A.details = {}; A.gains = {}; start(); };
  $$('[data-open]').forEach((b) => { b.onclick = () => {
    const { teams } = enrich(); const t = teams.find((x) => x.key === b.dataset.open); if (!t) return;
    const auto = b.dataset.auto;
    if (auto) {
      // open the build-next team's card (wherever it ranks) and start the upgrade tests
      A.open[t.key] = true; drawMain();
      const el = $('#rec-' + cssId(t.key));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else showSingle(t);
      loadDetails(t, 'gains'); return;
    }
    A.open[t.key] = !A.open[t.key]; refreshCard(t); if (A.open[t.key]) loadDetails(t);
  }; });
  $$('[data-gains]').forEach((b) => { b.onclick = () => { const { teams } = enrich(); const t = teams.find((x) => x.key === b.dataset.gains); if (t) runGains(t); }; });
}
function showSingle(t) {
  const recs = $('.recs'); if (!recs) return;
  recs.insertAdjacentHTML('afterbegin', teamCard(t, null, 'overall')); bindResults();
  const el = $('#rec-' + cssId(t.key)); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export { stepper };
