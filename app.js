(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = t => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

let S = null, role = null;
let sel = { trans: null, src: null };
let flashSeen = undefined, mirrorFlash = undefined;
let pollTimer = null, failCount = 0, shownId = null, audioCtx = null, wake = null;

try { sel = { ...sel, ...JSON.parse(localStorage.getItem('cuecam_sel2') || '{}') }; } catch {}
const saveSel = () => { try { localStorage.setItem('cuecam_sel2', JSON.stringify(sel)); } catch {} };

const srcs = () => S?.config?.sources || [];
const srcName = id => srcs().find(c => c.id === id)?.name || (id ? id : '—');

/* ---------------- network ---------------- */
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401) { role = null; show('login'); throw new Error(j.error || 'Belum login'); }
  if (!r.ok) throw new Error(j.error || 'Gagal ' + r.status);
  return j;
}
async function poll() {
  clearTimeout(pollTimer);
  try {
    const j = await api('/api/state?v=' + (S?.v || 0));
    failCount = 0; setConn(true);
    if (!j.same) { S = j; role = j.role; heal(); render(); }
  } catch { failCount++; if (role) setConn(false); }
  if (role) pollTimer = setTimeout(poll, document.hidden ? 3000 : (failCount ? 2000 : 600));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && role) poll(); });
function setConn(ok) {
  for (const id of ['ctlDot', 'swDot']) { const d = $(id); d.classList.toggle('on', ok); d.classList.toggle('bad', !ok); }
  $('ctlStat').textContent = ok ? 'Tersambung' : 'Koneksi terputus';
}

/* Tanpa database server bisa kosong lagi setelah restart.
   Browser sutradara menyimpan salinan state dan mengirimkannya kembali. */
let healing = false;
async function heal() {
  if (role !== 'control' || !S) return;
  if (S.v) {
    if (!S.persistent) { try { localStorage.setItem('cuecam_backup', JSON.stringify({ config: S.config, last: S.last, history: S.history })); } catch {} }
    return;
  }
  if (healing || S.persistent) return;
  let backup = null;
  try { backup = JSON.parse(localStorage.getItem('cuecam_backup') || 'null'); } catch {}
  if (!backup) return;
  healing = true;
  try { await api('/api/action', { type: 'restore', state: backup }); S.v = 0; setTimeout(poll, 50); } catch {}
  healing = false;
}

/* ---------------- routing ---------------- */
function show(name) { for (const id of ['login', 'home', 'control', 'sw']) $(id).classList.toggle('hide', id !== name); }
function view() {
  if (!role) return 'login';
  const h = location.hash.slice(1);
  if (role === 'view') return 'sw';
  if (h === 'control') return 'control';
  if (h === 'switcher') return 'sw';
  return 'home';
}
function route() {
  const v = view(); show(v);
  if (v === 'sw') shownId = null;
  render();
}
addEventListener('hashchange', route);
function render() {
  if (!S) return;
  document.title = S.config.title;
  $('memWarn').classList.toggle('hide', !!S.persistent);
  const v = view();
  if (v === 'control') renderControl();
  else if (v === 'sw') renderSwitcher();
  else if (v === 'home') $('homeTitle').textContent = S.config.title;
}

/* ---------------- login ---------------- */
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); $('loginErr').textContent = '';
  try {
    const j = await api('/api/login', { pin: $('pin').value });
    role = j.role; $('pin').value = ''; S = null;
    await poll(); route();
  } catch (err) { $('loginErr').textContent = err.message; }
});
async function logout() { try { await api('/api/logout', {}); } catch {} role = null; S = null; clearTimeout(pollTimer); location.hash = ''; show('login'); }
$('logout1').onclick = logout; $('logout2').onclick = logout;
$('goControl').onclick = () => location.hash = 'control';
$('goSwitcher').onclick = () => location.hash = 'switcher';
$('toHome').onclick = () => location.hash = '';
$('swMenu').onclick = () => location.hash = '';

/* ---------------- control ---------------- */
function renderControl() {
  const cfg = S.config;
  $('ctlTitle').textContent = cfg.title;
  if (!sel.trans || !cfg.transitions.includes(sel.trans)) sel.trans = cfg.transitions[0];
  if (!sel.src || !cfg.sources.some(c => c.id === sel.src)) sel.src = cfg.sources[0]?.id;
  const sig = JSON.stringify(cfg);
  if ($('trans').dataset.sig !== sig) {
    $('trans').dataset.sig = sig;
    $('trans').innerHTML = cfg.transitions.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('');
    $('srcs').innerHTML = cfg.sources.map((c, i) => `<button data-c="${esc(c.id)}" title="Shortcut ${i + 1}">${esc(c.name)}</button>`).join('');
    $('quick').innerHTML = cfg.quick.map(q => `<button data-t="${esc(q)}">${esc(q)}</button>`).join('');
  }
  const acked = S.last && S.ack?.id === S.last.id;
  $('ackStat').textContent = !S.last ? 'Belum ada perintah' : acked ? 'Diterima ✓ ' + hhmm(S.ack.t) : 'Terkirim, menunggu OK';
  $('ackStat').classList.toggle('ok', !!acked);
  const q = S.last;
  $('mSrc').textContent = q ? srcName(q.src) : 'MENUNGGU';
  $('mTrans').textContent = q ? q.trans : '';
  $('mDesc').textContent = q ? q.desc : 'Belum ada perintah';
  $('mMeta').textContent = q ? 'Dikirim ' + hhmm(q.t) : '';
  const mf = S.flash?.id || null;
  if (mirrorFlash === undefined) mirrorFlash = mf;
  else if (mf && mf !== mirrorFlash) { mirrorFlash = mf; strobe($('mirror')); }
  if (q && $('mirror').dataset.id !== q.id) {
    const had = !!$('mirror').dataset.id;
    $('mirror').dataset.id = q.id;
    if (had) { const m = $('mirror'); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); }
  }
  paintSel();
  $('hist').innerHTML = S.history.slice(0, 40).map((h, i) =>
    `<li><span class="t">${esc(hhmm(h.t))}</span><span class="x"><b>${esc(srcName(h.src))}</b> ${esc(h.trans)}${h.desc ? ' · ' + esc(h.desc) : ''}</span><button data-i="${i}">Ulang</button></li>`
  ).join('') || '<li class="t">Belum ada perintah</li>';
}
function paintSel() {
  document.querySelectorAll('#trans button').forEach(b => b.classList.toggle('sel', b.dataset.s === sel.trans));
  document.querySelectorAll('#srcs button').forEach(b => b.classList.toggle('sel', b.dataset.c === sel.src));
  $('pvS').textContent = srcName(sel.src);
  $('pvT').textContent = sel.trans || '';
  $('pvD').textContent = $('desc').value.trim().toUpperCase();
  saveSel();
}
$('trans').onclick = e => { const b = e.target.closest('button'); if (b) { sel.trans = b.dataset.s; paintSel(); } };
$('srcs').onclick = e => { const b = e.target.closest('button'); if (b) { sel.src = b.dataset.c; paintSel(); } };
$('quick').onclick = e => { const b = e.target.closest('button'); if (b) { $('desc').value = b.dataset.t; paintSel(); $('desc').focus(); } };
$('desc').oninput = paintSel;
$('desc').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
$('send').onclick = () => send();
$('clearHist').onclick = () => act({ type: 'clearHistory' });
$('flashBtn').onclick = () => act({ type: 'flash' });
function strobe(el) { el.classList.remove('strobe', 'flash', 'flashT'); void el.offsetWidth; el.classList.add('strobe'); clearTimeout(el._st); el._st = setTimeout(() => el.classList.remove('strobe'), 2500); }
$('hist').onclick = e => { const b = e.target.closest('button'); if (!b) return; const h = S.history[+b.dataset.i]; if (h) act({ type: 'cue', src: h.src, trans: h.trans, desc: h.desc }); };
document.addEventListener('keydown', e => {
  if (view() !== 'control' || !$('settings').classList.contains('hide')) return;
  if (e.target.matches('input,textarea')) return;
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && srcs()[n - 1]) { sel.src = srcs()[n - 1].id; paintSel(); }
  if (e.key === 'f' || e.key === 'F') act({ type: 'flash' });
});
async function act(body) {
  try { await api('/api/action', body); await poll(); }
  catch (e) { $('ctlStat').textContent = e.message; }
}
async function send() {
  const body = { type: 'cue', src: sel.src, trans: sel.trans, desc: $('desc').value };
  $('desc').value = ''; paintSel();
  const btn = $('send'); btn.textContent = 'MENGIRIM…';
  await act(body);
  btn.textContent = 'TERKIRIM ✓'; setTimeout(() => btn.textContent = 'KIRIM', 900);
}

/* ---------------- settings ---------------- */
let draft = null;
$('openSettings').onclick = () => {
  const c = S.config;
  draft = c.sources.map(x => ({ ...x }));
  $('sTitle').value = c.title;
  $('sTrans').value = c.transitions.join('\n');
  $('sQuick').value = c.quick.join('\n');
  $('setErr').textContent = '';
  paintDraft();
  $('settings').classList.remove('hide');
};
$('closeSettings').onclick = () => $('settings').classList.add('hide');
function syncDraft() { document.querySelectorAll('#sSrcs input').forEach((inp, i) => { if (draft[i]) draft[i].name = inp.value; }); }
function paintDraft() {
  $('srcCount').textContent = draft.length;
  $('sSrcs').innerHTML = draft.map((c, i) => `<div class="r"><span>${i + 1}</span><input value="${esc(c.name)}" maxlength="30" aria-label="Nama source ${i + 1}"><button type="button" data-del="${i}" aria-label="Hapus">✕</button></div>`).join('');
}
$('srcPlus').onclick = () => { syncDraft(); if (draft.length >= 24) return; draft.push({ id: 's' + Date.now().toString(36), name: 'CAM ' + (draft.length + 1) }); paintDraft(); };
$('srcMinus').onclick = () => { syncDraft(); if (draft.length > 1) { draft.pop(); paintDraft(); } };
$('sSrcs').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; syncDraft(); if (draft.length > 1) { draft.splice(+b.dataset.del, 1); paintDraft(); } };
$('setForm').addEventListener('submit', async e => {
  e.preventDefault(); syncDraft();
  const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
  try {
    await api('/api/action', { type: 'config', config: { title: $('sTitle').value, sources: draft, transitions: lines($('sTrans').value), quick: lines($('sQuick').value) } });
    $('settings').classList.add('hide');
    await poll();
  } catch (err) { $('setErr').textContent = err.message; }
});

/* ---------------- switcher view ---------------- */
function renderSwitcher() {
  $('swMenu').classList.toggle('hide', role !== 'control');
  $('swTitle').textContent = S.config.title;
  const fid = S.flash?.id || null;
  if (flashSeen === undefined) flashSeen = fid;
  else if (fid && fid !== flashSeen) {
    flashSeen = fid;
    strobe($('sw'));
    beep(1320, 4);
    try { navigator.vibrate && navigator.vibrate([200, 80, 200, 80, 200]); } catch {}
  }
  const q = S.last;
  const acked = q && S.ack?.id === q.id;
  $('ackBtn').disabled = !q || acked;
  $('ackBtn').textContent = acked ? 'OK ✓' : 'OK';
  if (!q) {
    $('swSrc').textContent = 'MENUNGGU'; $('swTrans').textContent = ''; $('swDesc').textContent = 'Belum ada perintah dari sutradara'; $('swMeta').textContent = '';
    shownId = null; return;
  }
  if (q.id === shownId) return;
  const isNew = shownId !== null;
  shownId = q.id;
  $('swSrc').textContent = srcName(q.src);
  $('swTrans').textContent = q.trans;
  $('swDesc').textContent = q.desc;
  $('swMeta').textContent = hhmm(q.t);
  if (isNew) {
    const v = $('sw'); v.classList.remove('flashT'); void v.offsetWidth; v.classList.add('flashT');
    beep(1046, 2);
    try { navigator.vibrate && navigator.vibrate([150, 60, 150]); } catch {}
  }
}
$('ackBtn').onclick = async () => {
  if (!S?.last) return;
  $('ackBtn').disabled = true;
  try { await api('/api/action', { type: 'ack', id: S.last.id }); await poll(); } catch { $('ackBtn').disabled = false; }
};
function beep(freq, times) {
  if (!audioCtx) return;
  try {
    for (let i = 0; i < times; i++) {
      const at = audioCtx.currentTime + i * 0.18;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; g.gain.setValueAtTime(.25, at);
      g.gain.exponentialRampToValueAtTime(.001, at + .14);
      o.connect(g).connect(audioCtx.destination); o.start(at); o.stop(at + .15);
    }
  } catch {}
}
async function fs() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) await (el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.());
    else await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.());
  } catch {}
}
$('fsBtn').onclick = fs;
$('tapBtn').onclick = async () => {
  $('tap').classList.add('hide');
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); await audioCtx.resume(); } catch {}
  await fs();
  try { wake = await navigator.wakeLock?.request('screen'); } catch {}
};
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && wake) { try { wake = await navigator.wakeLock.request('screen'); } catch {} }
});

/* ---------------- boot ---------------- */
(async () => {
  try { const j = await api('/api/state'); S = j; role = j.role; setConn(true); heal(); route(); poll(); }
  catch { show('login'); }
})();
})();
