import { readState, writeState, requireRole, json, clean, DEFAULT_CONFIG } from './_lib.js';

// POST /api/action  {type: 'cue'|'live'|'config'|'clearHistory', ...}
export async function POST(request) {
  const { error } = requireRole(request, 'control');
  if (error) return error;
  let b = {};
  try { b = await request.json(); } catch {}
  const s = await readState();
  const camIds = s.config.cameras.map(c => c.id);

  if (b.type === 'cue') {
    const target = b.cam === 'all' ? 'all' : clean(b.cam, 20);
    if (target !== 'all' && !camIds.includes(target)) return json({ error: 'Kamera tidak dikenal' }, { status: 400 });
    const cue = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      shot: clean(b.shot, 40).toUpperCase(),
      desc: clean(b.desc, 120).toUpperCase(),
      cam: target,
      t: Date.now()
    };
    for (const id of target === 'all' ? camIds : [target]) s.cues[id] = cue;
    s.history = [cue, ...s.history].slice(0, 50);
  } else if (b.type === 'live') {
    s.live = b.cam && camIds.includes(b.cam) ? b.cam : null;
  } else if (b.type === 'config') {
    const c = b.config || {};
    const seen = new Set();
    let cameras = (Array.isArray(c.cameras) ? c.cameras : [])
      .slice(0, 16)
      .map((x, i) => {
        let id = clean(x.id, 20).replace(/[^a-z0-9_-]/gi, '') || 'c' + Date.now().toString(36) + i;
        while (seen.has(id)) id += 'x';
        seen.add(id);
        return { id, name: clean(x.name, 30) || 'CAM ' + (i + 1) };
      });
    if (!cameras.length) cameras = DEFAULT_CONFIG.cameras;
    const list = (a, fb) => {
      const v = (Array.isArray(a) ? a : []).map(x => clean(x, 40).toUpperCase()).filter(Boolean).slice(0, 40);
      return v.length ? v : fb;
    };
    s.config = {
      title: clean(c.title, 40) || 'CueCam',
      cameras,
      shots: list(c.shots, DEFAULT_CONFIG.shots),
      quick: (Array.isArray(c.quick) ? c.quick : []).map(x => clean(x, 40).toUpperCase()).filter(Boolean).slice(0, 30)
    };
    const ids = new Set(cameras.map(x => x.id));
    for (const k of Object.keys(s.cues)) if (!ids.has(k)) delete s.cues[k];
    if (s.live && !ids.has(s.live)) s.live = null;
  } else if (b.type === 'clearHistory') {
    s.history = [];
  } else {
    return json({ error: 'Aksi tidak dikenal' }, { status: 400 });
  }

  await writeState(s);
  return json({ ok: true, v: s.v });
}
