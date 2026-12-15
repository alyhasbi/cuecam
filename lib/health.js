import { readState, json, STORE, BOOT } from './core.js';

// GET /api/health  -> cek penyimpanan tanpa membuka data apa pun
export async function GET() {
  const t = Date.now();
  try {
    const s = await readState(true);
    return json({ ok: true, store: STORE, boot: BOOT, hasState: !!s.v, ms: Date.now() - t });
  } catch (e) {
    return json({ ok: false, store: STORE, error: String(e.message || e).slice(0, 200) }, { status: 500 });
  }
}
