import { checkPin, makeCookie, json } from './core.js';

const tries = globalThis.__cuecamTries || (globalThis.__cuecamTries = new Map());

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'x';
  const t = tries.get(ip) || { n: 0, at: 0 };
  if (t.n >= 8 && Date.now() - t.at < 60_000) return json({ error: 'Terlalu banyak percobaan, tunggu 1 menit' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch {}
  const role = checkPin(body.pin);
  if (!role) {
    tries.set(ip, { n: t.n + 1, at: Date.now() });
    return json({ error: 'PIN salah' }, { status: 401 });
  }
  tries.delete(ip);
  return json({ role }, { headers: { 'Set-Cookie': makeCookie(role) } });
}
