// Satu function untuk semua endpoint, supaya tanpa database pun semua request
// berbagi memori instance yang sama.
import * as login from '../lib/login.js';
import * as logout from '../lib/logout.js';
import * as state from '../lib/state.js';
import * as action from '../lib/action.js';
import * as health from '../lib/health.js';
import { json } from '../lib/core.js';

const routes = { login, logout, state, action, health };

function pick(request) {
  const url = new URL(request.url);
  const p = url.searchParams.get('p') || url.pathname.replace(/^\/api\/?/, '');
  return routes[p.replace(/[^a-z]/g, '')];
}

export async function GET(request) {
  const r = pick(request);
  return r?.GET ? r.GET(request) : json({ error: 'Not found' }, { status: 404 });
}
export async function POST(request) {
  const r = pick(request);
  return r?.POST ? r.POST(request) : json({ error: 'Not found' }, { status: 404 });
}
