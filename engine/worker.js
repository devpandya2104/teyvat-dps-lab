/* One gcsim WebAssembly instance per worker (classic worker: wasm_exec.js is not a module).
 * Every worker can simulate; worker 0 also aggregates results and produces sample logs.
 * gcsim (AGPL-3.0): https://github.com/genshinsim/gcsim. See engine/LICENSE-gcsim.txt. */
importScripts('wasm_exec.js');

let go = null;
const send = (msg, transfer) => postMessage(msg, transfer || []);
const errOf = (s) => { try { return JSON.parse(s).error || String(s); } catch (e) { return String(s); } };

function guard(id, fn) {
  try {
    const out = fn();
    if (go && go.exited) return send({ id, error: 'The simulator crashed (probably out of memory). Reload the page.', fatal: true });
    return out;
  } catch (e) {
    return send({ id, error: String(e && e.message || e), fatal: !!(go && go.exited) });
  }
}

self.onmessage = async (ev) => {
  const m = ev.data; const id = m.id;
  switch (m.type) {
    case 'load':
      try {
        go = new Go();
        const inst = await WebAssembly.instantiate(m.module, go.importObject);
        go.run(inst); // never resolves: the Go program parks on a channel and serves calls
        send({ id, ok: true });
      } catch (e) { send({ id, error: String(e && e.message || e), fatal: true }); }
      return;
    case 'validate':
      return guard(id, () => { const r = JSON.parse(validateConfig(m.cfg)); send(r.error ? { id, error: r.error } : { id, result: r }); });
    case 'init':
      return guard(id, () => { const r = initializeWorker(m.cfg); send(r ? { id, error: errOf(r) } : { id, ok: true }); });
    case 'sim':
      return guard(id, () => {
        const r = simulate();
        if (typeof r === 'string') return send({ id, error: errOf(r) });
        send({ id, result: r }, [r.buffer]);
      });
    case 'aggInit':
      return guard(id, () => { const r = JSON.parse(initializeAggregator(m.cfg)); send(r.error ? { id, error: r.error } : { id, result: r }); });
    case 'agg':
      return guard(id, () => { const r = aggregate(m.result); send(r ? { id, error: errOf(r) } : { id, ok: true }); });
    case 'flush':
      return guard(id, () => { const r = flush(); if (typeof r === 'string') return send({ id, error: errOf(r) }); send({ id, result: r.result }); });
    case 'sample':
      return guard(id, () => { const r = sample(m.cfg, String(m.seed || Date.now())); const p = JSON.parse(r); send(p.error ? { id, error: p.error } : { id, result: r }); });
    default:
      send({ id, error: 'unknown request ' + m.type });
  }
};
