import { readState, requireRole, json, persistent, BOOT } from './core.js';

// GET /api/state?v=<version>  -> {same:true} if nothing changed
export async function GET(request) {
  const { role, error } = requireRole(request, 'view');
  if (error) return error;
  const v = Number(new URL(request.url).searchParams.get('v') || 0);
  const s = await readState();
  if (v && s.v === v) return json({ same: true, v });
  return json({ ...s, role, persistent, boot: BOOT, now: Date.now() });
}
