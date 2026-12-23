// A small in-memory Firestore for tests: documents, subcollections, where/limit/orderBy, batches,
// transactions, getAll, and the FieldValue operations the functions use.
const DEL = { op: 'delete' }, NOW = { op: 'now' };
class TS { constructor(ms) { this.ms = ms; } toMillis() { return this.ms; } toDate() { return new Date(this.ms); } static fromMillis(ms) { return new TS(ms); } static now() { return new TS(Date.now()); } }
const FieldValue = { serverTimestamp: () => NOW, delete: () => DEL, increment: (n) => ({ op: 'inc', n }), arrayUnion: (...v) => ({ op: 'union', v }), arrayRemove: (...v) => ({ op: 'remove', v }) };
const plain = (o) => o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
const isDel = (v) => v === DEL || v?.constructor?.name === 'DeleteTransform';
const isNow = (v) => v === NOW || v?.constructor?.name === 'ServerTimestampTransform';
function value(v, old) {
  if (isNow(v)) return new TS(Date.now());
  if (v?.op === 'inc') return (old || 0) + v.n;
  if (v?.op === 'union') return [...new Set([...(old || []), ...v.v])];
  if (v?.op === 'remove') return (old || []).filter((x) => !v.v.includes(x));
  if (Array.isArray(v)) return v.map((x) => value(x));
  if (plain(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && !isDel(x)).map(([k, x]) => [k, value(x)]));
  return v;
}
const copy = (v) => (Array.isArray(v) ? v.map(copy) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
const at = (d, f) => f.split('.').reduce((a, k) => a?.[k], d);
const cmp = (v) => (typeof v?.toMillis === 'function' ? v.toMillis() : v);
function merge(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b)) { if (v === undefined) continue; if (isDel(v)) delete o[k]; else if (plain(v) && plain(o[k])) o[k] = merge(o[k], v); else o[k] = value(v, o[k]); } return o; }
const err = (m, code) => Object.assign(new Error(m), { code });

function fakeDb() {
  const store = new Map(); let auto = 0;
  const snap = (path) => ({ id: path.split('/').pop(), ref: doc(path), exists: store.has(path), data: () => (store.has(path) ? copy(store.get(path)) : undefined) });
  function doc(path) {
    if (path.split('/').length % 2 || path.split('/').some((x) => !x)) throw err(`bad document path "${path}"`);
    return {
      id: path.split('/').pop(), path, get: async () => snap(path), collection: (c) => col(`${path}/${c}`),
      set: async (d, o) => { store.set(path, o?.merge ? merge(store.get(path) || {}, d) : value(d)); },
      create: async (d) => { if (store.has(path)) throw err('ALREADY_EXISTS', 6); store.set(path, value(d)); },
      update: async (d) => {
        if (!store.has(path)) throw err(`NOT_FOUND ${path}`, 5);
        const o = copy(store.get(path));
        for (const [k, v] of Object.entries(d)) { const ks = k.split('.'), last = ks.pop(); let t = o; ks.forEach((x) => { t[x] = plain(t[x]) ? t[x] : {}; t = t[x]; }); if (isDel(v)) delete t[last]; else t[last] = value(v, t[last]); }
        store.set(path, o);
      },
      delete: async () => { store.delete(path); },
    };
  }
  function col(name, f = [], max = Infinity) {
    return {
      doc: (id) => doc(`${name}/${id || `auto${++auto}`}`), add: async (d) => { const r = doc(`${name}/auto${++auto}`); await r.set(d); return r; },
      where: (a, op, b) => col(name, [...f, [a, op, b]], max), limit: (n) => col(name, f, n), orderBy: () => col(name, f, max), select: () => col(name, f, max),
      get: async () => {
        const docs = [];
        for (const [p, d] of store) {
          if (!p.startsWith(`${name}/`) || p.slice(name.length + 1).includes('/')) continue;
          if (f.every(([a, op, b]) => { const x = cmp(at(d, a)), y = cmp(b); return op === '==' ? x === y : op === '>' ? x > y : op === '>=' ? x >= y : op === '<=' ? x <= y : op === 'in' ? y.includes(x) : op === 'array-contains' ? (x || []).includes(y) : false; })) docs.push(snap(p));
        }
        const out = docs.slice(0, max); return { docs: out, size: out.length, empty: !out.length };
      },
    };
  }
  const writer = () => { const ops = []; const add = (k) => (r, ...a) => { ops.push([r, k, a]); }; return { ops, api: { set: add('set'), update: add('update'), delete: add('delete'), create: add('create') } }; };
  const commit = async (ops) => { const before = new Map(store); try { for (const [r, k, a] of ops) await r[k](...a); } catch (e) { store.clear(); before.forEach((v, k) => store.set(k, v)); throw e; } };
  let queue = Promise.resolve();
  return {
    store, doc, collection: (c) => col(c), settings() {}, getAll: async (...r) => r.map((x) => snap(x.path)),
    batch: () => { const w = writer(); return { ...w.api, commit: () => commit(w.ops) }; },
    runTransaction: (fn) => { const run = queue.then(async () => { const w = writer(); const out = await fn({ ...w.api, get: (r) => r.get(), getAll: async (...r) => r.map((x) => snap(x.path)) }); await commit(w.ops); return out; }); queue = run.catch(() => {}); return run; },
  };
}
function fakeBucket() {
  const files = new Map();
  const file = (name) => ({
    name, save: async (buf, o = {}) => { files.set(name, { buf: Buffer.from(buf), type: o.contentType }); }, delete: async () => { files.delete(name); },
    getMetadata: async () => { const f = files.get(name); if (!f) throw err('no file', 404); return [{ size: f.buf.length, contentType: f.type }]; },
    download: async () => [files.get(name).buf], createReadStream: () => require('node:stream').Readable.from([files.get(name).buf]),
  });
  return { files, file, getFiles: async ({ prefix }) => [[...files.keys()].filter((k) => k.startsWith(prefix)).map(file)] };
}
module.exports = { fakeDb, fakeBucket, FieldValue, Timestamp: TS };
