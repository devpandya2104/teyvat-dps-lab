/* Teyvat DPS Lab: router + home + character pages. The team lab lives in lab.js. */
import { GAME } from './game-data.js';
import { $, $$, esc, icon, nameOf, elementOf, fmt, ago, store, ELEMENTS, WEAPON_TYPES, cap } from './ui.js';
import { teamsFor, DB_SITE } from './db.js';
import { renderLab, leaveLab } from './lab.js';

const app = $('#app');

// ---------- theme ----------
$('#themeBtn').onclick = () => {
  const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t; store.set('theme', t);
};

// ---------- router ----------
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const parts = h.split('/').filter(Boolean);
  if (parts[0] !== 'lab') leaveLab();
  window.scrollTo(0, 0);
  if (!parts.length) return home();
  if (parts[0] === 'c' && parts[1]) return charPage(decodeURIComponent(parts[1]));
  if (parts[0] === 'lab' && parts[1]) return renderLab(app, decodeURIComponent(parts[1]));
  if (parts[0] === 'about') return about();
  return home();
}
window.addEventListener('hashchange', route);

// ---------- home ----------
const H = { q: '', el: '', wt: '' };
function home() {
  document.title = 'Teyvat DPS Lab · Genshin team DPS calculator';
  const chars = Object.entries(GAME.chars)
    .filter(([k]) => !/^lumine/.test(k)) // one Traveler per element is enough (Aether and Lumine share kits)
    .sort((a, b) => (b[1].rarity - a[1].rarity) || a[1].name.localeCompare(b[1].name));
  app.innerHTML = `
    <section class="hero">
      <h1>See what your team <em>really</em> does.</h1>
      <p>Pick a character to browse every community-tested team, ranked by damage. Open one, swap in your own build, and get team DPS plus a hit-by-hit breakdown in seconds. The full simulator runs in your browser.</p>
      <div class="steps">
        <div class="panel step"><b>1 · Pick a character</b><span>Every team for them from the KQM sim database, sorted by DPS.</span></div>
        <div class="panel step"><b>2 · Make it yours</b><span>Constellations, weapon, sets, main stats, substat rolls, or import your Irminsul scan.</span></div>
        <div class="panel step"><b>3 · Simulate</b><span>Hundreds of runs with gcsim: DPS, each member's share, rotation timeline, every hit's maths.</span></div>
      </div>
    </section>
    <div class="filters">
      <input class="input" id="q" type="search" placeholder="Search characters…" value="${esc(H.q)}" aria-label="Search characters">
      <button class="chip ${H.el ? '' : 'on'}" data-el-f="">All</button>
      ${ELEMENTS.map((e) => `<button class="chip ${H.el === e ? 'on' : ''}" data-el-f="${e}" data-el="${e}"><span class="el-dot"></span>${cap(e)}</button>`).join('')}
      <select class="input" id="wt" aria-label="Weapon type"><option value="">Any weapon</option>${WEAPON_TYPES.map((w) => `<option value="${w}" ${H.wt === w ? 'selected' : ''}>${cap(w)}</option>`).join('')}</select>
    </div>
    <div class="grid" id="grid"></div>`;
  const draw = () => {
    const q = H.q.toLowerCase();
    $('#grid').innerHTML = chars.filter(([k, c]) => (!H.el || c.element === H.el) && (!H.wt || c.weapon === H.wt) && (!q || c.name.toLowerCase().includes(q)))
      .map(([k, c]) => `<a class="cc r${c.rarity}" href="#/c/${encodeURIComponent(k)}" data-el="${c.element}" title="${esc(c.name)}">
        <span class="el-dot"></span><span class="art">${icon('char', k)}</span><span class="nm">${esc(c.name.replace(/^Aether \((\w+)\)$/, 'Traveler ($1)'))}</span></a>`).join('')
      || '<p class="muted">No characters match.</p>';
  };
  draw();
  $('#q').oninput = (e) => { H.q = e.target.value; draw(); };
  $('#wt').onchange = (e) => { H.wt = e.target.value; draw(); };
  $$('[data-el-f]').forEach((b) => { b.onclick = () => { H.el = b.dataset.elF; $$('[data-el-f]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }; });
}

// ---------- character page ----------
async function charPage(key) {
  const c = GAME.chars[key];
  const name = nameOf('char', key);
  document.title = `${name} teams · Teyvat DPS Lab`;
  app.innerHTML = `<a class="back" href="#/">← All characters</a>
    <div class="chead" data-el="${elementOf(key)}">${icon('char', key)}<div><h1>${esc(name)}</h1>
      <div class="stats3" id="cstats"><span><span class="spinner" style="width:14px;height:14px;border-width:2px"></span> Loading community teams…</span></div></div></div>
    <div id="cbody"></div>`;
  let teams;
  try { teams = await teamsFor(key); } catch (e) {
    $('#cbody').innerHTML = `<div class="panel pad err">Couldn't reach the KQM database: ${esc(e.message)}. Check your connection and reload.</div>`; return;
  }
  if (location.hash !== '#/c/' + encodeURIComponent(key)) return;
  if (!teams.length) {
    $('#cstats').innerHTML = '';
    $('#cbody').innerHTML = `<div class="panel pad"><p>No community teams for ${esc(name)} yet.</p><p class="muted">Teams appear here once someone submits a sim to the <a href="${DB_SITE}" target="_blank" rel="noopener">KQM gcsim database</a>.</p></div>`;
    return;
  }
  const best = teams[0].dps;
  const mateCount = {};
  teams.forEach((t) => t.chars.forEach((m) => { if (m !== key) mateCount[m] = (mateCount[m] || 0) + 1; }));
  const mates = Object.keys(mateCount).sort((a, b) => mateCount[b] - mateCount[a]).slice(0, 18);
  const S = { mates: new Set(), shown: 40, st: false };
  $('#cstats').innerHTML = `<span><b>${teams.length >= 500 ? "top 500" : teams.length}</b> teams</span><span>best <b>${fmt(best)}</b> DPS</span>${teams.length < 500 ? `<span>median <b>${fmt(teams[Math.floor(teams.length / 2)].dps)}</b></span>` : ""}`;
  const draw = () => {
    const list = teams.filter((t) => Array.from(S.mates).every((m) => t.chars.includes(m)) && (!S.st || t.targets === 1));
    $('#cbody').innerHTML = `
      <div class="mates"><span class="lbl" style="margin-right:6px">With</span>
        ${mates.map((m) => `<button class="chip ${S.mates.has(m) ? 'on' : ''}" data-m="${m}" title="${esc(nameOf('char', m))}">${icon('char', m)}${esc(nameOf('char', m).split(' ').pop())} <span class="faint">${mateCount[m]}</span></button>`).join('')}
        <button class="chip ${S.st ? 'on' : ''}" id="st">Single target only</button>
      </div>
      <p class="muted" style="margin:6px 0 12px">${list.length} team${list.length === 1 ? '' : 's'}. DPS is per target, as submitted. Open one to simulate it with your own builds.</p>
      <div class="teams">${list.slice(0, S.shown).map((t, i) => teamCard(t, i, key, best)).join('')}</div>
      ${list.length > S.shown ? `<div style="text-align:center;padding-bottom:40px"><button class="btn" id="more">Show more (${list.length - S.shown})</button></div>` : ''}`;
    $$('[data-m]').forEach((b) => { b.onclick = () => { const m = b.dataset.m; S.mates.has(m) ? S.mates.delete(m) : S.mates.add(m); S.shown = 40; draw(); }; });
    $('#st').onclick = () => { S.st = !S.st; draw(); };
    const more = $('#more'); if (more) more.onclick = () => { S.shown += 40; draw(); };
  };
  draw();
}

function teamCard(t, i, mainKey, best) {
  const order = t.chars.slice().sort((a, b) => (a === mainKey ? -1 : b === mainKey ? 1 : 0));
  const byName = {}; t.team.forEach((m) => { byName[m.name] = m; });
  return `<a class="panel tc" href="#/lab/${encodeURIComponent(t.id)}">
    <span class="rank">${i + 1}</span>
    <span class="four">${order.map((k) => { const m = byName[k] || {}; return `<span class="mini-char ${k === mainKey ? 'main' : ''}" data-el="${elementOf(k)}" title="${esc(nameOf('char', k))}${m.weapon ? ' · ' + esc(nameOf('weapon', m.weapon.name)) + ' R' + m.weapon.refine : ''}">${icon('char', k)}<span class="cons">C${m.cons || 0}</span></span>`; }).join('')}</span>
    <span class="desc-col"><div class="desc">${esc(t.description || order.map((k) => nameOf('char', k)).join(' · '))}</div>
      <div class="by">by ${esc(t.submitter)} · ${ago(t.created)}${t.targets > 1 ? ` · ${t.targets} targets` : ''}</div></span>
    <span class="dps"><b>${fmt(t.dps)}</b><small>DPS</small><div class="bar"><i style="width:${Math.max(2, 100 * t.dps / best)}%"></i></div></span>
  </a>`;
}

// ---------- about ----------
function about() {
  document.title = 'How it works · Teyvat DPS Lab';
  app.innerHTML = `<a class="back" href="#/">← Home</a>
  <div class="panel pad" style="margin:16px 0 40px;max-width:820px">
    <h1 style="font-family:var(--display);margin-top:0">How it works</h1>
    <p><b>The simulator.</b> Every number comes from <a href="https://github.com/genshinsim/gcsim" target="_blank" rel="noopener">gcsim</a>, the community's open-source Genshin combat simulator. It models each character's kit frame by frame: energy, cooldowns, buffs, reactions, hitlag and crit randomness. We compile it to WebAssembly and run it in your browser across several worker threads, so your builds never leave your device.</p>
    <p><b>The teams.</b> Rotations and team builds come from the <a href="https://db.kqm.gg" target="_blank" rel="noopener">KQM gcsim database</a>, where theorycrafters submit and review sims. Builds there follow the KQM standard: a 4-star or better weapon and set, 5-star +20 artifacts, two rolls in every substat and 20 extra rolls placed for the character. Each team shows who submitted it.</p>
    <p><b>Your changes.</b> When you edit a character, only their build lines change. The rotation script stays exactly as the submitter wrote it, so a rotation built around one weapon or constellation can behave differently with another. Check the warnings (energy, failed actions) after each run.</p>
    <p><b>Hit breakdown.</b> One representative run is replayed with full logging. Each hit shows the scaling stat, talent multiplier, damage bonus, crit, enemy resistance and defence multipliers, matching the in-game damage formula.</p>
    <h2 style="font-family:var(--display)">Source &amp; licences</h2>
    <p>gcsim is licensed under the GNU Affero General Public License v3 (versions up to v2.47.2 under MIT). This site bundles a gcsim build and is distributed under the same AGPL-3.0 licence. The complete source of this site, including the exact gcsim version (see <code>engine/GCSIM_VERSION.txt</code>), is public at <a href="https://github.com/devpandya2104/teyvat-dps-lab" target="_blank" rel="noopener">github.com/devpandya2104/teyvat-dps-lab</a>.</p>
    <p class="muted">Genshin Impact, its characters, names and artwork belong to HoYoverse. This is an unofficial fan tool.</p>
  </div>`;
}

route();
