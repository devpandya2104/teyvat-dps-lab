/* Runs gcsim in the browser: compiles the WASM once, shares it with a pool of workers,
 * spreads iterations across them and aggregates on worker 0. */

class Pool {
  constructor() { this.workers = []; this.seq = 0; this.pending = new Map(); this.ready = null; this.runId = 0; }

  start(onStatus) {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      onStatus && onStatus('Downloading the simulator (one time, cached afterwards)…');
      const resp = await fetch('engine/gcsim.wasm');
      if (!resp.ok) throw new Error('Could not load engine/gcsim.wasm (' + resp.status + ')');
      const module = WebAssembly.compileStreaming && /wasm/.test(resp.headers.get('content-type') || '')
        ? await WebAssembly.compileStreaming(resp)
        : await WebAssembly.compile(await resp.arrayBuffer());
      const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
      onStatus && onStatus(`Starting ${n} simulation workers…`);
      for (let i = 0; i < n; i++) {
        const w = new Worker('engine/worker.js');
        w.onmessage = (ev) => this._reply(ev.data);
        w.onerror = (e) => console.error('worker error', e);
        this.workers.push(w);
      }
      await Promise.all(this.workers.map((w) => this.call(w, { type: 'load', module })));
      onStatus && onStatus('');
      return this;
    })();
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }

  call(w, msg, transfer) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      w.postMessage(Object.assign({ id }, msg), transfer || []);
    });
  }
  _reply(d) {
    const p = this.pending.get(d.id); if (!p) return;
    this.pending.delete(d.id);
    if (d.error) { const e = new Error(d.error); e.fatal = d.fatal; p.reject(e); } else p.resolve(d.result !== undefined ? d.result : d.ok);
  }

  get size() { return this.workers.length; }
  async validate(cfg) { await this.start(); return this.call(this.workers[0], { type: 'validate', cfg }); }
  async sample(cfg, seed) { await this.start(); return JSON.parse(await this.call(this.workers[0], { type: 'sample', cfg, seed })); }
  cancel() { this.runId++; }

  /* Simulate `iterations` times. onProgress(done, total, partialResult|null). Resolves to the parsed result. */
  async run(cfg, iterations, onProgress) {
    await this.start();
    const run = ++this.runId;
    const agg = this.workers[0];
    const meta = await this.call(agg, { type: 'aggInit', cfg });
    await Promise.all(this.workers.map((w) => this.call(w, { type: 'init', cfg })));
    let issued = 0, done = 0; let nextFlush = Math.max(20, Math.round(iterations / 5));
    const cancelled = () => run !== this.runId;
    const loop = async (w) => {
      while (issued < iterations && !cancelled()) {
        issued++;
        const buf = await this.call(w, { type: 'sim' });
        if (cancelled()) return;
        await this.call(agg, { type: 'agg', result: buf }, [buf.buffer]);
        done++;
        if (done >= nextFlush && done < iterations && onProgress) {
          nextFlush += Math.max(20, Math.round(iterations / 5));
          const part = JSON.parse(await this.call(agg, { type: 'flush' }));
          if (!cancelled()) onProgress(done, iterations, part);
        } else if (onProgress) onProgress(done, iterations, null);
      }
    };
    await Promise.all(this.workers.map(loop));
    if (cancelled()) throw new Error('cancelled');
    const res = JSON.parse(await this.call(agg, { type: 'flush' }));
    res._meta = meta;
    return res;
  }
}

export const engine = new Pool();
