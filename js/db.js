/* Community team configs from the KQM gcsim database (db.kqm.gg). Results are cached for the session. */
const DB = 'https://db.kqm.gg/api/db';
const cache = new Map();

async function query(q) {
  const key = JSON.stringify(q);
  if (cache.has(key)) return cache.get(key);
  const p = fetch(DB + '?q=' + encodeURIComponent(key)).then((r) => {
    if (!r.ok) throw new Error('KQM database answered ' + r.status);
    return r.json();
  }).then((j) => (j.data || []).map(normalize));
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

function normalize(e) {
  const s = e.summary || {};
  return {
    id: e._id, config: e.config, description: e.description || '', submitter: e.submitter || 'unknown',
    created: (e.create_date || 0) * 1000, shareKey: e.share_key,
    chars: s.char_names || (s.team || []).map((t) => t.name),
    team: s.team || [], dps: s.mean_dps_per_target || 0, targets: s.target_count || 1,
    duration: s.sim_duration ? s.sim_duration.mean : 0,
  };
}

// the API pages at 100 entries; fetch up to 5 pages
export async function teamsFor(charKey) {
  const out = [];
  for (let skip = 0; skip < 500; skip += 100) {
    const page = await query({ query: { 'summary.char_names': charKey }, sort: { 'summary.mean_dps_per_target': -1 }, limit: 100, skip });
    out.push(...page);
    if (page.length < 100) break;
  }
  return out.sort((a, b) => b.dps - a.dps);
}
export const teamById = (id) => query({ query: { _id: id }, limit: 1 }).then((l) => l[0] || null);
export const DB_SITE = 'https://db.kqm.gg';
/* Any filter the API accepts ($in, $nin, $and), best DPS first. */
export const teamsWhere = (filter, limit, skip) => query({ query: filter, sort: { 'summary.mean_dps_per_target': -1 }, limit, skip: skip || 0 });
