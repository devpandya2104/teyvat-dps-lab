import { GAME } from './game-data.js';

export const $ = (s, r) => (r || document).querySelector(s);
export const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KIND = { char: 'chars', weapon: 'weapons', set: 'sets' };
export const info = (kind, key) => (GAME[KIND[kind]] || {})[key] || null;
export const nameOf = (kind, key) => (info(kind, key) || {}).name || prettyKey(key);
export const prettyKey = (k) => String(k || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
export const elementOf = (key) => (info('char', key) || {}).element || 'physical';

export function icon(kind, key, cls) {
  const i = info(kind, key);
  if (i && i.icon) return `<img class="ic ic-${kind}${cls ? ' ' + cls : ''}" src="assets/${kind}/${encodeURIComponent(key)}.png" alt="" loading="lazy" decoding="async">`;
  const label = (i ? i.name : String(key || '?')).slice(0, 2);
  return `<span class="ic ic-${kind} ic-ph${cls ? ' ' + cls : ''}" aria-hidden="true">${esc(label)}</span>`;
}

export function fmt(n, digits) {
  if (n == null || isNaN(n)) return '–';
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(digits != null ? digits : 2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(digits != null ? digits : 1) + 'k';
  return Math.round(n).toLocaleString('en-US');
}
export const full = (n) => (n == null || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-US'));
export const pct = (x, d) => (x * 100).toFixed(d == null ? 1 : d) + '%';
export const ago = (ms) => {
  if (!ms) return '';
  const d = (Date.now() - ms) / 864e5;
  if (d < 1) return 'today'; if (d < 2) return 'yesterday'; if (d < 30) return Math.round(d) + ' days ago';
  if (d < 365) return Math.round(d / 30) + ' months ago';
  return new Date(ms).toLocaleDateString('en-GB', { year: 'numeric', month: 'short' });
};

export const store = {
  get(k, d) { try { const v = localStorage.getItem('dpslab.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('dpslab.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

export const ELEMENTS = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
export const WEAPON_TYPES = ['sword', 'claymore', 'polearm', 'bow', 'catalyst'];
export const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
/* Short display name: "Raiden", "Ayaka", "Hu Tao", "Traveler". */
const SHORT = { raidenshogun: 'Raiden', yaemiko: 'Yae Miko', hutao: 'Hu Tao', kukishinobu: 'Kuki', yunjin: 'Yun Jin', lanyan: 'Lan Yan', yumemizukimizuki: 'Mizuki', shikanoinheizou: 'Heizou' };
export const shortName = (k) => SHORT[k] || (/^(aether|lumine)/.test(k) ? 'Traveler' : nameOf('char', k).split(' ').pop());
