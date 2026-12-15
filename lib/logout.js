import { clearCookie, json } from './core.js';

export async function POST() {
  return json({ ok: true }, { headers: { 'Set-Cookie': clearCookie() } });
}
