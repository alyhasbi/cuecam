import { clearCookie, json } from './_lib.js';

export async function POST() {
  return json({ ok: true }, { headers: { 'Set-Cookie': clearCookie() } });
}
