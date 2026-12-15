import crypto from 'node:crypto';
import { put, get } from '@vercel/blob';

const KEY = 'cuecam:state';
const COOKIE = 'cuecam_session';
const MAX_AGE = 60 * 60 * 24 * 30;

export const DEFAULT_CONFIG = {
  title: 'CueCam',
  sources: [
    { id: 'c1', name: 'CAM 1' },
    { id: 'c2', name: 'CAM 2' },
    { id: 'c3', name: 'CAM 3' },
    { id: 'c4', name: 'CAM 4' }
  ],
  transitions: ['CUT', 'MIX', 'WIPE', 'DIP', 'FADE TO BLACK'],
  quick: ['FOCUS KE PEMBICARA', 'FOCUS KE MODERATOR', 'FOCUS KE PENONTON', 'WIDE PANGGUNG']
};

function emptyState() {
  return { v: 0, config: DEFAULT_CONFIG, last: null, ack: null, flash: null, history: [] };
}

/* ---------- storage ----------
   Prioritas: Upstash Redis (kalau ada) > Vercel Blob (private) > memori (dev lokal).
   Dengan Blob, tiap instance menyimpan salinan sebentar (CACHE_MS) supaya jumlah
   operasi baca tetap kecil walau banyak HP polling. */
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const USE_REDIS = !!(REST_URL && REST_TOKEN);
const USE_BLOB = !USE_REDIS && !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const persistent = USE_REDIS || USE_BLOB;
export const STORE = USE_REDIS ? 'redis' : USE_BLOB ? 'blob' : 'memory';
export const BOOT = Math.random().toString(36).slice(2, 10);
const BLOB_PATH = 'cuecam/state.json';
const CACHE_MS = 700;

const mem = globalThis.__cuecamMem || (globalThis.__cuecamMem = { value: null, at: 0, etag: null, inflight: null });

async function redis(cmd) {
  const r = await fetch(REST_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    cache: 'no-store'
  });
  if (!r.ok) throw new Error('Redis error ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

async function blobRead() {
  const r = await get(BLOB_PATH, { access: 'private', useCache: false, ifNoneMatch: mem.etag || undefined });
  if (!r) { mem.value = null; mem.etag = null; return; }
  if (r.statusCode === 304) return;
  mem.value = await new Response(r.stream).text();
  mem.etag = r.blob.etag;
}

async function loadRaw(fresh) {
  if (USE_REDIS) return redis(['GET', KEY]);
  if (!USE_BLOB) return mem.value;
  if (fresh || Date.now() - mem.at > CACHE_MS) {
    if (!mem.inflight) mem.inflight = blobRead().then(() => { mem.at = Date.now(); }).finally(() => { mem.inflight = null; });
    await mem.inflight;
  }
  return mem.value;
}

export async function readState(fresh = false) {
  const raw = await loadRaw(fresh);
  if (!raw) return emptyState();
  try {
    const s = JSON.parse(raw);
    const c = s.config || {};
    if (!c.sources && c.cameras) c.sources = c.cameras;
    const config = { title: c.title || DEFAULT_CONFIG.title, sources: c.sources || DEFAULT_CONFIG.sources, transitions: c.transitions || DEFAULT_CONFIG.transitions, quick: c.quick || DEFAULT_CONFIG.quick };
    const base = emptyState();
    return { v: s.v || 0, config, last: s.last ?? null, ack: s.ack ?? null, flash: s.flash ?? null, history: Array.isArray(s.history) ? s.history.filter(h => h && h.src) : base.history };
  } catch {
    return emptyState();
  }
}

export async function writeState(s) {
  s.v = Math.max(Date.now(), (s.v || 0) + 1);
  const raw = JSON.stringify(s);
  if (USE_REDIS) await redis(['SET', KEY, raw]);
  else if (USE_BLOB) {
    const r = await put(BLOB_PATH, raw, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 });
    mem.value = raw; mem.at = Date.now(); mem.etag = r.etag || null;
  } else mem.value = raw;
  return s;
}

/* ---------- auth ---------- */
const SECRET = process.env.AUTH_SECRET || process.env.CONTROL_PIN || 'dev-secret-change-me';

function sign(payload) {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

export function makeCookie(role) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `${role}.${exp}`;
  const val = `${payload}.${sign(payload)}`;
  const secure = process.env.VERCEL ? '; Secure' : '';
  return `${COOKIE}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`;
}

export function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function getRole(request) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [role, exp, sig] = m[1].split('.');
  if (!role || !exp || !sig) return null;
  const good = sign(`${role}.${exp}`);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return role === 'control' || role === 'view' ? role : null;
}

export function checkPin(pin) {
  const p = String(pin || '').trim();
  // Di Vercel PIN wajib dari env. Default hanya untuk dev lokal.
  const onVercel = !!process.env.VERCEL;
  const control = process.env.CONTROL_PIN || (onVercel ? '' : 'control123');
  const view = process.env.VIEW_PIN || (onVercel ? '' : 'view123');
  if (!control) return null;
  const eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  if (p && eq(p, control)) return 'control';
  if (p && view && eq(p, view)) return 'view';
  return null;
}

/* ---------- helpers ---------- */
export function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(init.headers || {}) }
  });
}

export function requireRole(request, need) {
  const role = getRole(request);
  if (!role) return { error: json({ error: 'Belum login' }, { status: 401 }) };
  if (need === 'control' && role !== 'control') return { error: json({ error: 'Butuh akses control' }, { status: 403 }) };
  return { role };
}

export const clean = (s, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
