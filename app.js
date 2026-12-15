(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = t => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

let S = null;            // state from server
let role = null;
let sel = { shot: null, cam: null };
let pollTimer = null, failCount = 0, shownT = 0, audioCtx = null, wake = null;

try { const s = JSON.parse(localStorage.getItem('cuecam_sel') || '{}'); sel = { ...sel, ...s }; } catch {}
const saveSel = () => { try { localStorage.setItem('cuecam_sel', JSON.stringify(sel)); } catch {} };

const cams = () => S?.config?.cameras || [];
const camName = id => id === 'all' ? 'SEMUA KAMERA' : (cams().find(c => c.id === id)?.name || id);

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
    failCount = 0;
    setConn(true);
    if (!j.same) { S = j; role = j.role; render(); }
  } catch (e) {
    failCount++;
    if (role) setConn(false);
  }
  if (role) pollTimer = setTimeout(poll, document.hidden ? 3000 : (failCount ? 2000 : 700));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && role) poll(); });

function setConn(ok) {
  for (const id of ['ctlDot', 'camDot']) { const d = $(id); d.classList.toggle('on', ok); d.classList.toggle('bad', !ok); }
  $('ctlStat').textContent = ok ? 'Tersambung' : 'Koneksi terputus';
}

/* ---------------- routing ---------------- */
function show(name) {
  for (const id of ['login', 'home', 'control', 'camv']) $(id).classList.toggle('hide', id !== name);
}

function route() {
  if (!role) { show('login'); return; }
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'control' && role === 'control') { show('control'); renderControl(); }
  else if (h.startsWith('cam-')) { show('camv'); shownT = 0; renderCam(true); }
  else { show('home'); renderHome(); }
}
addEventListener('hashchange', route);

function render() {
  document.title = (S?.config?.title || 'CueCam');
  $('memWarn').classList.toggle('hide', !!S?.persistent);
  const h = location.hash.slice(1);
  if (!role) return show('login');
  if (h === 'control' && role === 'control') renderControl();
  else if (h.startsWith('cam-')) renderCam(false);
  else renderHome();
  if ($('login').classList.contains('hide') === false) route();
}

/* ---------------- login ---------------- */
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginErr').textContent = '';
  try {
    const j = await api('/api/login', { pin: $('pin').value });
    role = j.role; $('pin').value = '';
    S = null; await poll(); route();
  } catch (err) { $('loginErr').textContent = err.message; }
});
async function logout() { try { await api('/api/logout', {}); } catch {} role = null; S = null; clearTimeout(pollTimer); location.hash = ''; show('login'); }
$('logout1').onclick = logout;

/* ---------------- home ---------------- */
function renderHome() {
  $('homeTitle').textContent = S?.config?.title || 'CueCam';
  $('homeRole').textContent = role === 'control' ? 'Kamu masuk dengan akses control.' : 'Kamu masuk dengan akses view.';
  $('goControl').classList.toggle('hide', role !== 'control');
  $('homeCams').innerHTML = cams().map(c => `<button data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('');
}
$('homeCams').onclick = e => { const b = e.target.closest('button'); if (b) location.hash = 'cam-' + b.dataset.c; };
$('goControl').onclick = () => location.hash = 'control';
$('toHome').onclick = () => location.hash = '';

/* ---------------- control ---------------- */
function renderControl() {
  if (!S) return;
  const cfg = S.config;
  $('ctlTitle').textContent = cfg.title;
  if (!sel.shot || !cfg.shots.includes(sel.shot)) sel.shot = cfg.shots[0];
  if (!sel.cam || (sel.cam !== 'all' && !cfg.cameras.some(c => c.id === sel.cam))) sel.cam = cfg.cameras[0]?.id;
  const sig = JSON.stringify(cfg);
  if ($('shots').dataset.sig !== sig) {
    $('shots').dataset.sig = sig;
    $('shots').innerHTML = cfg.shots.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('');
    $('cams').innerHTML = cfg.cameras.map((c, i) => `<button data-c="${esc(c.id)}" title="Shortcut ${i + 1}">${esc(c.name)}</button>`).join('') + `<button data-c="all">SEMUA</button>`;
    $('quick').innerHTML = cfg.quick.map(q => `<button data-t="${esc(q)}">${esc(q)}</button>`).join('');
    $('tally').innerHTML = cfg.cameras.map(c => `<button data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('');
  }
  paintSel();
  document.querySelectorAll('#tally button').forEach(b => b.classList.toggle('on', b.dataset.c === S.live));
  $('nowList').innerHTML = cfg.cameras.map(c => {
    const q = S.cues[c.id];
    return `<div class="${S.live === c.id ? 'on' : ''}"><b>${esc(c.name)}</b><span>${q ? esc(q.shot + (q.desc ? ' · ' + q.desc : '')) : '<span class="mute">kosong</span>'}</span></div>`;
  }).join('');
  $('hist').innerHTML = S.history.slice(0, 30).map((h, i) =>
    `<li><span class="t">${esc(hhmm(h.t))}</span><span class="x"><b>${esc(camName(h.cam))} · ${esc(h.shot)}</b> ${esc(h.desc)}</span><button data-i="${i}">Ulang</button></li>`
  ).join('') || '<li class="t">Belum ada cue</li>';
}
function paintSel() {
  document.querySelectorAll('#shots button').forEach(b => b.classList.toggle('sel', b.dataset.s === sel.shot));
  document.querySelectorAll('#cams button').forEach(b => b.classList.toggle('sel', b.dataset.c === sel.cam));
  $('pvC').textContent = 'Pratinjau untuk ' + camName(sel.cam);
  $('pvS').textContent = sel.shot || '';
  $('pvD').textContent = $('desc').value.trim().toUpperCase();
  saveSel();
}
$('shots').onclick = e => { const b = e.target.closest('button'); if (b) { sel.shot = b.dataset.s; paintSel(); } };
$('cams').onclick = e => { const b = e.target.closest('button'); if (b) { sel.cam = b.dataset.c; paintSel(); } };
$('quick').onclick = e => { const b = e.target.closest('button'); if (b) { $('desc').value = 'SHOT ' + b.dataset.t; paintSel(); $('desc').focus(); } };
$('desc').oninput = paintSel;
$('desc').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); sendCue(); } };
$('send').onclick = () => sendCue();
document.querySelectorAll('#control [data-q]').forEach(b => b.onclick = () => sendCue({ shot: b.dataset.q, desc: '' }));
$('hist').onclick = e => { const b = e.target.closest('button'); if (!b) return; const h = S.history[+b.dataset.i]; if (h) sendCue({ shot: h.shot, desc: h.desc, cam: h.cam }); };
$('tally').onclick = e => { const b = e.target.closest('button'); if (b) act({ type: 'live', cam: S.live === b.dataset.c ? null : b.dataset.c }); };
$('tallyOff').onclick = () => act({ type: 'live', cam: null });
$('clearHist').onclick = () => act({ type: 'clearHistory' });
document.addEventListener('keydown', e => {
  if ($('control').classList.contains('hide') || !$('settings').classList.contains('hide')) return;
  if (e.target.matches('input,textarea')) return;
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && cams()[n - 1]) { sel.cam = cams()[n - 1].id; paintSel(); }
});

async function act(body) {
  try { await api('/api/action', body); await poll(); }
  catch (e) { $('ctlStat').textContent = e.message; }
}
async function sendCue(o = {}) {
  const body = { type: 'cue', shot: o.shot ?? sel.shot, desc: o.desc ?? $('desc').value, cam: o.cam ?? sel.cam };
  if (o.shot === undefined) $('desc').value = '';
  paintSel();
  const btn = $('send'); btn.textContent = 'MENGIRIM…';
  await act(body);
  btn.textContent = 'TERKIRIM ✓'; setTimeout(() => btn.textContent = 'KIRIM CUE', 900);
}

/* ---------------- settings ---------------- */
let draft = null;
$('openSettings').onclick = () => {
  const c = S.config;
  draft = c.cameras.map(x => ({ ...x }));
  $('sTitle').value = c.title;
  $('sShots').value = c.shots.join('\n');
  $('sQuick').value = c.quick.join('\n');
  $('setErr').textContent = '';
  paintDraft();
  $('settings').classList.remove('hide');
};
$('closeSettings').onclick = () => $('settings').classList.add('hide');
function syncDraft() { document.querySelectorAll('#sCams input').forEach((inp, i) => { if (draft[i]) draft[i].name = inp.value; }); }
function paintDraft() {
  $('camCount').textContent = draft.length;
  $('sCams').innerHTML = draft.map((c, i) => `<div class="r"><span>${i + 1}</span><input value="${esc(c.name)}" maxlength="30" aria-label="Nama kamera ${i + 1}"><button type="button" data-del="${i}" aria-label="Hapus">✕</button></div>`).join('');
}
$('camPlus').onclick = () => { syncDraft(); if (draft.length >= 16) return; draft.push({ id: 'c' + Date.now().toString(36), name: 'CAM ' + (draft.length + 1) }); paintDraft(); };
$('camMinus').onclick = () => { syncDraft(); if (draft.length > 1) { draft.pop(); paintDraft(); } };
$('sCams').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; syncDraft(); if (draft.length > 1) { draft.splice(+b.dataset.del, 1); paintDraft(); } };
$('setForm').addEventListener('submit', async e => {
  e.preventDefault(); syncDraft();
  const lines = v => v.split(/\n|,/).map(s => s.trim()).filter(Boolean);
  try {
    await api('/api/action', { type: 'config', config: { title: $('sTitle').value, cameras: draft, shots: lines($('sShots').value), quick: lines($('sQuick').value) } });
    $('settings').classList.add('hide');
    await poll();
  } catch (err) { $('setErr').textContent = err.message; }
});

/* ---------------- camera view ---------------- */
function renderCam(first) {
  if (!S) return;
  const id = decodeURIComponent(location.hash.slice(5));
  const cam = cams().find(c => c.id === id);
  if (!cam) { $('cMe').textContent = 'Kamera tidak ada'; $('cShot').textContent = '—'; $('cDesc').textContent = 'Kamera ini sudah dihapus. Pilih kamera lain.'; return; }
  $('cMe').textContent = cam.name;
  const on = S.live === id;
  $('camv').classList.toggle('live', on);
  $('cAir').classList.toggle('hide', !on);
  const q = S.cues[id];
  if (!q) { $('cShot').textContent = 'MENUNGGU'; $('cDesc').textContent = 'Belum ada cue dari sutradara'; $('cMeta').textContent = ''; return; }
  if (q.t === shownT) return;
  const isNew = shownT !== 0 && !first;
  shownT = q.t;
  $('cShot').textContent = q.shot;
  $('cDesc').textContent = q.desc;
  $('cMeta').textContent = (q.cam === 'all' ? 'Untuk semua kamera · ' : '') + hhmm(q.t);
  if (isNew) {
    const v = $('camv'); v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash');
    beep();
    try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch {}
  }
}
function beep() {
  if (!audioCtx) return;
  try {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(.25, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + .25);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + .26);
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
$('switchCam').onclick = () => location.hash = '';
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
  try { const j = await api('/api/state'); S = j; role = j.role; setConn(true); route(); poll(); }
  catch { show('login'); }
})();
})();
