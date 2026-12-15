import { readState, writeState, requireRole, json, clean, DEFAULT_CONFIG } from './core.js';

// POST /api/action
//   control: {type:'cue', src, trans, desc} {type:'config', config} {type:'clearHistory'} {type:'restore', state}
//   view:    {type:'ack', id}   (switcherman menekan OK)
export async function POST(request) {
  let b = {};
  try { b = await request.json(); } catch {}

  const need = b.type === 'ack' ? 'view' : 'control';
  const { error } = requireRole(request, need);
  if (error) return error;

  const s = await readState(true);
  const srcIds = s.config.sources.map(c => c.id);

  const newCue = (src, trans, desc) => ({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    src,
    trans: clean(trans, 30).toUpperCase(),
    desc: clean(desc, 120).toUpperCase(),
    t: Date.now()
  });

  if (b.type === 'cue') {
    const src = clean(b.src, 40);
    if (!srcIds.includes(src)) return json({ error: 'Kamera tidak dikenal' }, { status: 400 });
    const cue = newCue(src, b.trans, b.desc);
    s.last = cue;
    s.ack = null;
    s.history = [cue, ...s.history].slice(0, 60);
  } else if (b.type === 'flash') {
    s.flash = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now() };
  } else if (b.type === 'ack') {
    if (!s.last || s.last.id !== clean(b.id, 40)) return json({ ok: true, stale: true });
    s.ack = { id: s.last.id, t: Date.now() };
  } else if (b.type === 'config') {
    const c = b.config || {};
    const seen = new Set();
    let sources = (Array.isArray(c.sources) ? c.sources : [])
      .slice(0, 24)
      .map((x, i) => {
        let id = clean(x.id, 20).replace(/[^a-z0-9_-]/gi, '') || 's' + Date.now().toString(36) + i;
        while (seen.has(id)) id += 'x';
        seen.add(id);
        return { id, name: clean(x.name, 30).toUpperCase() || 'SOURCE ' + (i + 1) };
      });
    if (!sources.length) sources = DEFAULT_CONFIG.sources;
    const list = (a, max) => (Array.isArray(a) ? a : []).map(x => clean(x, 40).toUpperCase()).filter(Boolean).slice(0, max);
    const transitions = list(c.transitions, 20);
    s.config = {
      title: clean(c.title, 40) || DEFAULT_CONFIG.title,
      sources,
      transitions: transitions.length ? transitions : DEFAULT_CONFIG.transitions,
      quick: list(c.quick, 30)
    };
    const ids = new Set(sources.map(x => x.id));
    if (s.last && !ids.has(s.last.src)) s.last = null;
  } else if (b.type === 'restore') {
    // Tanpa database: server bisa restart dan kosong lagi. Browser sutradara mengirim ulang state terakhir.
    if (s.v) return json({ ok: true, skipped: true, v: s.v });
    const r = b.state || {};
    if (!r.config || !Array.isArray(r.config.sources)) return json({ error: 'State tidak valid' }, { status: 400 });
    const cfgOk = r.config;
    s.config = {
      title: clean(cfgOk.title, 40) || DEFAULT_CONFIG.title,
      sources: cfgOk.sources.slice(0, 24).map((x, i) => ({ id: clean(x.id, 20).replace(/[^a-z0-9_-]/gi, '') || 's' + i, name: clean(x.name, 30).toUpperCase() || 'SOURCE ' + (i + 1) })),
      transitions: (cfgOk.transitions || []).map(x => clean(x, 40).toUpperCase()).filter(Boolean).slice(0, 20),
      quick: (cfgOk.quick || []).map(x => clean(x, 40).toUpperCase()).filter(Boolean).slice(0, 30)
    };
    if (!s.config.transitions.length) s.config.transitions = DEFAULT_CONFIG.transitions;
    const ids = new Set(s.config.sources.map(x => x.id));
    const okCue = q => q && typeof q === 'object' && ids.has(q.src) ? { id: clean(q.id, 40), src: q.src, trans: clean(q.trans, 30), desc: clean(q.desc, 120), t: Number(q.t) || Date.now() } : null;
    s.last = okCue(r.last);
    s.history = (Array.isArray(r.history) ? r.history : []).map(okCue).filter(Boolean).slice(0, 60);
  } else if (b.type === 'clearHistory') {
    s.history = [];
  } else {
    return json({ error: 'Aksi tidak dikenal' }, { status: 400 });
  }

  await writeState(s);
  return json({ ok: true, v: s.v });
}
