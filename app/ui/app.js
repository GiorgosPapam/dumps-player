/* Dumps Player front end */
'use strict';
window.addEventListener('error', e => { window.__err = String(e.message) + ' @' + e.lineno; });
window.addEventListener('unhandledrejection', e => { window.__err = 'promise: ' + String(e.reason && (e.reason.message || e.reason)); });

const LETTERS = 'ABCDEFGHIJ';
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Shuffle and make sure the result differs from the original order (when that is possible). */
const shuffleNew = a => { if (a.length < 2) return a.slice(); for (let i = 0; i < 20; i++) { const r = shuffle(a); if (r.some((x, j) => x !== a[j])) return r; } return a.slice(1).concat(a[0]); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmtTime = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtDate = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

let API = null;
const S = {
  state: { settings: {}, stats: {}, marks: {}, sessions: [], history: [], activity: {}, notes: {}, flags: {} },
  exams: [], cache: {}, sess: null, exam: null, view: 'home', tick: null, lastTick: 0,
};

/* ------------------------------------------------------------------ boot */
function mockApi() {
  // Browser fallback for UI development (no Python backend).
  const ls = window.localStorage;
  return {
    list_exams: async () => { try { const ex = await (await fetch('dev_exam.json')).json(); S.cache.dev = ex; return [{ id: 'dev', title: ex.title, meta: ex.meta, count: ex.questions.length, numbers: ex.questions.map(q => q.n) }]; } catch { return []; } },
    get_exam: async id => S.cache[id],
    load_state: async () => JSON.parse(ls.getItem('dp_state') || '{}'),
    save_state: async st => { ls.setItem('dp_state', JSON.stringify(st)); return true; },
    import_file: async () => ({ ok: false, errors: ['Import needs the desktop app.'] }),
    export_exam: async () => false, rename_exam: async () => true, remove_exam: async () => true, open_data_folder: async () => true,
    cloud_status: async () => ({ cloud: false, activated: false }), get_folders: async () => ({ ok: true, folders: [] }),
    get_info: async () => ({ version: 'dev', repo: '', frozen: false }), check_update: async () => ({ ok: false, error: 'dev mode' }),
  };
}

async function boot() {
  API = window.pywebview ? window.pywebview.api : mockApi();
  const st = await API.load_state();
  Object.assign(S.state, st || {});
  for (const k of ['stats', 'marks', 'activity', 'notes', 'flags']) S.state[k] = S.state[k] || {};
  for (const k of ['sessions', 'history']) S.state[k] = S.state[k] || [];
  S.state.settings = Object.assign({ theme: 'dark', fs: 16, candidate: '', accent: 'blue', goal: 30, sound: true, confetti: true, navMin: false }, S.state.settings);
  backfillActivity();
  applySettings();
  S.cloud = API.cloud_status ? await API.cloud_status() : { cloud: false, activated: false };
  if (S.cloud.activated && S.cloud.label) S.state.settings.candidate = S.cloud.label;  // name comes from the license
  if (S.cloud.cloud && !S.cloud.activated) { renderLicenseGate(); return; }  // must activate a license first
  const quick = API.start_library ? await API.start_library() : null;  // last known library: no waiting for the server
  if (quick?.exams?.length) { S.exams = quick.exams; S.folders = quick.folders || []; }
  else await refreshExams();
  renderHome();
  updaterInit();
  if (S.cloud.cloud && S.cloud.activated) startLibrarySync(true);  // background sync with the team library
}
let booted = false;
const bootOnce = () => { if (!booted) { booted = true; boot(); } };
window.addEventListener('pywebviewready', bootOnce);
window.addEventListener('DOMContentLoaded', () => {
  // Desktop app loads from file:// and must wait for the Python bridge; http:// is browser dev mode.
  const poll = setInterval(() => { if (window.pywebview && window.pywebview.api && window.pywebview.api.list_exams) { clearInterval(poll); bootOnce(); } }, 100);
  if (location.protocol !== 'file:') setTimeout(() => { if (!booted) { clearInterval(poll); bootOnce(); } }, 1500);
});

/* ------------------------------------------------------------- persistence */
let saveTimer = null;
function persist(now) {
  clearTimeout(saveTimer);
  const go = () => API.save_state(S.state);
  if (now) return go();
  saveTimer = setTimeout(go, 400);
}
window.addEventListener('beforeunload', () => { if (S.sess) syncSession(); API.save_state(S.state); });

function applySettings() {
  const st = S.state.settings;
  document.body.classList.toggle('light', st.theme === 'light');
  document.body.classList.toggle('nav-min', !!st.navMin);
  document.documentElement.style.setProperty('--fs', st.fs + 'px');
  const a = ACCENTS[st.accent] || ACCENTS.blue, r = document.documentElement.style;
  r.setProperty('--accent', a[0]); r.setProperty('--accent2', a[1]); r.setProperty('--accent-rgb', a[2]);
  $('#btnTheme').innerHTML = ico(st.theme === 'light' ? 'moon' : 'sun');
  $('#btnNav').innerHTML = ico('menu');
}
/* Switch to a normal page: leaves exam focus mode and highlights the menu entry. */
function enterPage(view, navKey) {
  S.view = view; S.viewSince = Date.now(); stopTick(); S.sess = null;
  document.body.classList.remove('focus');
  renderNav(navKey || view);
  if (typeof maybeOfferUpdate === 'function') setTimeout(maybeOfferUpdate, 600);
}
$('#btnTheme').onclick = () => { S.state.settings.theme = S.state.settings.theme === 'light' ? 'dark' : 'light'; applySettings(); persist(); };
$('#btnFontUp').onclick = () => { S.state.settings.fs = Math.min(24, S.state.settings.fs + 1); applySettings(); persist(); };
$('#btnFontDown').onclick = () => { S.state.settings.fs = Math.max(12, S.state.settings.fs - 1); applySettings(); persist(); };

async function refreshExams(skipFolders) {
  S.exams = await API.list_exams();
  // don't wipe known folders with a transiently-empty result
  if (API.get_folders && !skipFolders) { try { const r = await API.get_folders(); if (r && r.ok && r.folders && r.folders.length) S.folders = r.folders; } catch { /* offline: keep what we have */ } }
  S.folders = S.folders || [];
  for (const id of Object.keys(S.cache)) if (!S.exams.some(e => e.id === id)) delete S.cache[id];
}
async function loadExam(id) {
  if (!S.cache[id]) {
    const meta = S.exams.find(e => e.id === id) || {};
    if (meta.shared) toast(`Loading ${meta.title || 'exam'}…`, 8000);
    try { S.cache[id] = await API.get_exam(id, meta.version || ''); }
    catch (err) { toast(String(err.message || err), 8000); throw err; }
    if (meta.shared) { const t = $('#toast'); if (t) t.classList.add('hidden'); }
  }
  const ex = S.cache[id];
  if (!ex._map) { ex._map = {}; for (const q of ex.questions) ex._map[q.n] = q; }
  return ex;
}

/* ------------------------------------------------------------- ui helpers */
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms);
}
function modal(html, onMount) {
  $('#modal').innerHTML = html; $('#modalBack').classList.remove('hidden');
  if (onMount) onMount($('#modal'));
}
function closeModal() { $('#modalBack').classList.add('hidden'); $('#modal').innerHTML = ''; }
function ask(title, msg, buttons) {
  // buttons: [{label, value, cls}]
  return new Promise(res => {
    modal(`<h2>${esc(title)}</h2><div>${msg}</div><div class="modal-actions">${buttons.map((b, i) => `<button data-i="${i}" class="${b.cls || ''}">${esc(b.label)}</button>`).join('')}</div>`, m => {
      m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { closeModal(); res(buttons[+b.dataset.i].value); });
    });
  });
}
function prompt2(title, label, value) {
  return new Promise(res => {
    modal(`<h2>${esc(title)}</h2><div class="opt-line" style="flex-direction:column;align-items:stretch">${esc(label)}<input id="p2" value="${esc(value)}"></div>
      <div class="modal-actions"><button id="p2c">Cancel</button><button id="p2o" class="primary">OK</button></div>`, m => {
      const inp = $('#p2', m); inp.focus(); inp.select();
      $('#p2c', m).onclick = () => { closeModal(); res(null); };
      $('#p2o', m).onclick = () => { closeModal(); res(inp.value.trim()); };
      inp.onkeydown = e => { if (e.key === 'Enter') $('#p2o', m).click(); };
    });
  });
}
function segsHtml(segs) {
  return (segs || []).map(s => s.t === 'img'
    ? `<img class="seg-img" src="${s.v}" alt="exhibit">`
    : s.v.split('\n').map(p => `<p>${esc(p)}</p>`).join('')).join('');
}
function setTopInfo(html) { $('#topinfo').innerHTML = html || ''; }
function stopTick() { clearInterval(S.tick); S.tick = null; }

/* lightbox */
document.addEventListener('click', e => {
  const img = e.target.closest('.qscroll img, .study img, .results img');
  if (img && !e.target.closest('.opt:not(.locked)')) { e.stopPropagation(); openLightbox(img.src); }
}, true);
function openLightbox(src) { const lb = $('#lightbox'); $('#lbImg').src = src; lb.classList.remove('hidden', 'zoom'); }
$('#lightbox').onclick = e => { const lb = $('#lightbox'); if (e.target.id === 'lbImg') lb.classList.toggle('zoom'); else lb.classList.add('hidden'); };

/* --------------------------------------------------------------- stats */
function qStats(examId, n) { return (S.state.stats[examId] || {})[n] || { seen: 0, ok: 0, wrong: 0 }; }
function recordResult(examId, n, ok) {
  const all = S.state.stats[examId] = S.state.stats[examId] || {};
  const s = all[n] = all[n] || { seen: 0, ok: 0, wrong: 0 };
  s.seen++; if (ok) { s.ok++; s.lastOk = Date.now(); } else { s.wrong++; s.lastWrong = Date.now(); }
  srsUpdate(s, ok);
  logActivity(ok);
}
function marks(examId) { return S.state.marks[examId] = S.state.marks[examId] || []; }
function isMarked(examId, n) { return marks(examId).includes(n); }
function toggleMark(examId, n) {
  const m = marks(examId); const i = m.indexOf(n);
  if (i >= 0) m.splice(i, 1); else m.push(n);
  persist();
}

/* ============================================================ LIBRARY */
// Vendor folders (from the License Manager) -> certification tracks -> exam cards.
function libraryGroups() {
  const by = new Map();
  for (const e of S.exams) { const v = vendorOf(e); if (!by.has(v.id)) by.set(v.id, { v, exams: [] }); by.get(v.id).exams.push(e); }
  return [...by.values()].sort((a, b) => (a.v.id.startsWith('v-') || a.v.id === 'other') - (b.v.id.startsWith('v-') || b.v.id === 'other') || a.v.name.localeCompare(b.v.name));
}
function renderLibrary(vendorId, term) {
  enterPage('library'); setTopInfo('');
  S.libVendor = vendorId || null;
  const sessions = S.state.sessions.filter(s => S.exams.some(e => e.id === s.examId));
  const groups = libraryGroups();
  const g = vendorId && groups.find(x => x.v.id === vendorId);
  if (vendorId && !g) return renderLibrary();
  const v = $('#view');
  v.innerHTML = `<div class="page"><div class="page-in fade-in">
    <div class="page-head"><div>
        <div class="crumbs"><a id="crLib">Exam library</a>${g ? ` <span>›</span> <b>${esc(g.v.name)}</b>` : ''}</div>
        <h1 class="row" style="gap:14px;align-items:center">${g ? vendorLogo(g.v, 44) : ''}${g ? esc(g.v.name) : 'Exam library'}</h1>
        <div class="sub">${g ? `${g.exams.length} exam${g.exams.length === 1 ? '' : 's'} · ${g.exams.reduce((a, e) => a + e.count, 0)} questions`
          : S.cloud?.activated ? `Your shared library${S.cloud.label ? ' · ' + esc(S.cloud.label) : ''}. New exams you add are shared automatically.` : 'Import exam PDFs — they are filed under their vendor automatically.'}</div></div>
      <div class="spacer"></div>
      <input id="libSearch" placeholder="Search exams…" value="${esc(term || '')}" style="width:210px">
      <button id="btnData" title="Open the Exams folder">${ico('folder')} Folder</button>
      <button id="btnAdd" class="primary">${ico('plus')} Add exam…</button></div>
    ${sessions.length ? `<div class="banner">${ico('clock')} You have <a id="lnkSess">${sessions.length} saved session${sessions.length > 1 ? 's' : ''}</a> you can resume.</div>` : ''}
    <div id="libBody"></div></div></div>`;
  $('#btnAdd').onclick = importExam;
  $('#btnData').onclick = () => API.open_data_folder();
  $('#crLib').onclick = () => renderLibrary();
  if (sessions.length) $('#lnkSess').onclick = showSessions;
  let tm; $('#libSearch').oninput = ev => { clearTimeout(tm); tm = setTimeout(() => drawLibBody(groups, g, ev.target.value.trim()), 150); };
  drawLibBody(groups, g, term || '');
}
function drawLibBody(groups, g, term) {
  const body = $('#libBody'); if (!body) return;
  if (!S.exams.length) {
    body.innerHTML = S.cloud?.activated
      ? `<div class="empty"><div class="em-ico">☁️</div><div class="big">Your library is empty</div>No exams are shared with your license yet. Import a PDF with <b>Add exam…</b> and it's shared automatically, or ask your admin for access.</div>`
      : `<div class="empty"><div class="em-ico">📚</div><div class="big">No exams yet</div>Click <b>Add exam…</b> and choose an exam PDF — it's filed under its vendor automatically.</div>`;
    return;
  }
  const t = term.toLowerCase();
  const match = e => !t || [e.title, e.meta?.code, e.meta?.name, e.meta?.vendor, trackOf(e)].join(' ').toLowerCase().includes(t);
  if (!g && !t) {
    body.innerHTML = `<div class="folders">${groups.map(({ v, exams }) => {
      const tracks = [...new Set(exams.map(trackOf))];
      const ready = Math.round(exams.reduce((a, e) => a + mastery(e).ready, 0) / exams.length);
      const due = exams.reduce((a, e) => a + mastery(e).due, 0);
      return `<div class="folder" data-v="${esc(v.id)}" style="--vc:${v.color}">
        <div class="row" style="gap:14px;flex-wrap:nowrap">${vendorLogo(v, 50)}<div style="min-width:0"><h3>${esc(v.name)}</h3>
          <div class="muted small">${exams.length} exam${exams.length === 1 ? '' : 's'} · ${exams.reduce((a, e) => a + e.count, 0)} questions${due ? ` · ${due} due` : ''}</div></div></div>
        <div class="chips">${tracks.slice(0, 6).map(x => `<span class="chip-s">${esc(x)}</span>`).join('')}${tracks.length > 6 ? `<span class="chip-s">+${tracks.length - 6}</span>` : ''}</div>
        <div class="row small muted" style="gap:8px">Readiness <div class="mini-bar" style="flex:1"><div style="width:${ready}%"></div></div><b style="color:var(--text)">${ready}%</b></div></div>`;
    }).join('')}</div>`;
    body.querySelectorAll('[data-v]').forEach(f => f.onclick = () => renderLibrary(f.dataset.v));
    return;
  }
  const list = (g ? g.exams : S.exams).filter(match);
  if (!list.length) { body.innerHTML = '<div class="empty"><div class="big">No matching exams</div></div>'; return; }
  const tracks = new Map();
  for (const e of list) { const k = (g ? '' : vendorOf(e).name + ' · ') + trackOf(e); if (!tracks.has(k)) tracks.set(k, []); tracks.get(k).push(e); }
  body.innerHTML = [...tracks.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([k, ex]) =>
    `<div class="track"><h2 class="track-h">${esc(k)} <span class="muted small">${ex.length} exam${ex.length === 1 ? '' : 's'}</span></h2><div class="cards" data-track="${esc(k)}"></div></div>`).join('');
  for (const [k, ex] of tracks) { const box = body.querySelector(`[data-track="${CSS.escape(k)}"]`); ex.forEach(e => box.appendChild(examCard(e))); }
}
function examCard(e) {
  const hist = S.state.history.filter(h => h.examId === e.id);
  const last = hist[hist.length - 1];
  const best = hist.length ? Math.max(...hist.map(h => h.pct)) : null;
  const m = mastery(e);
  const c = document.createElement('div'); c.className = 'card';
  c.innerHTML = `<div class="c-top">${ringSvg(m.ready, 64, 7, 'var(--accent)', `<b style="font-size:1em">${m.ready}%</b>`)}
      <div style="flex:1;min-width:0"><h3>${esc(e.title)}</h3><div class="muted small">${esc(e.meta?.name || '')}${e.meta?.version ? ' · v' + esc(e.meta.version) : ''}</div>
      <div class="muted small">${e.shared ? `${ico('cloud')} shared · ` : ''}${m.due} due for review</div></div>
      <button class="icon ghost" data-a="more" title="More">⋯</button></div>
    ${masteryBar(m)}
    <div class="stats">
      <div class="stat"><b>${e.count}</b><span>questions</span></div>
      <div class="stat"><b>${m.mastered}</b><span>mastered</span></div>
      <div class="stat"><b>${m.weak}</b><span>need work</span></div>
      <div class="stat"><b>${hist.length}</b><span>attempts</span></div>
      <div class="stat"><b>${last ? last.pct + '%' : '–'}</b><span>last score</span></div>
      <div class="stat"><b>${best !== null ? best + '%' : '–'}</b><span>best score</span></div>
    </div>
    <div class="actions">
      <button class="primary" data-a="start">${ico('play')} Start…</button>
      <button data-a="quick" title="10 random questions in training mode">${ico('zap')} Quick 10</button>
      <button data-a="flash">${ico('cards')} Flashcards</button>
      <button data-a="study">${ico('book')} Study</button>
      <button data-a="hist">${ico('chart')} History</button>
    </div>`;
  c.querySelector('[data-a=start]').onclick = () => openStartDialog(e.id);
  c.querySelector('[data-a=quick]').onclick = () => quickQuiz(e.id);
  c.querySelector('[data-a=flash]').onclick = () => renderFlash(e.id);
  c.querySelector('[data-a=study]').onclick = () => renderStudy(e.id);
  c.querySelector('[data-a=hist]').onclick = () => renderHistory(e.id);
  c.querySelector('[data-a=more]').onclick = () => examMenu(e);
  return c;
}

function examMenu(e) {
  const cloud = !!e.shared;
  modal(`<h2>${esc(e.title)}</h2>
    <div class="muted small" style="margin-bottom:12px">${cloud ? `${ico('cloud')} In the shared library` : 'Local exam'}${e.meta?.version ? ' · v' + esc(e.meta.version) : ''}</div>
    <div class="row">
      <button id="mExp">${ico('download')} Export .json</button>
      <button id="mRst">Reset my statistics</button>
    </div>
    ${cloud ? `<div class="muted small" style="margin-top:12px">To remove or rename a shared exam for everyone, use the License Manager. Importing a newer version replaces it automatically.</div>` : '<div class="row" style="margin-top:8px"><button id="mDel" class="danger">Remove</button></div>'}
    <div class="modal-actions"><button id="mClose">Close</button></div>`, m => {
    $('#mClose', m).onclick = closeModal;
    $('#mExp', m).onclick = async () => { closeModal(); if (await API.export_exam(e.id)) toast('Exported'); };
    $('#mRst', m).onclick = async () => {
      if (await ask('Reset my statistics', 'Clear your answer statistics, marks and history for this exam on this PC?', [{ label: 'Cancel', value: false }, { label: 'Reset', value: true, cls: 'primary' }])) {
        delete S.state.stats[e.id]; delete S.state.marks[e.id]; S.state.history = S.state.history.filter(h => h.examId !== e.id); persist(true); closeModal(); renderLibrary(S.libVendor);
      }
    };
    if ($('#mDel', m)) $('#mDel', m).onclick = async () => {
      if (await ask('Remove exam', `Remove <b>${esc(e.title)}</b>? Your statistics and history for it are removed too.`, [{ label: 'Cancel', value: false }, { label: 'Remove', value: true, cls: 'primary' }])) {
        await API.remove_exam(e.id);
        delete S.state.stats[e.id]; delete S.state.marks[e.id];
        S.state.sessions = S.state.sessions.filter(s => s.examId !== e.id);
        S.state.history = S.state.history.filter(h => h.examId !== e.id);
        persist(true); closeModal(); await refreshExams(); renderLibrary(S.libVendor);
      }
    };
  });
}

// Big exams come down in parts the first time they are opened on a PC.
window.onDownloadProgress = info => {
  const e = S.exams.find(x => x.id === info.id);
  toast(`Loading ${e ? e.title : 'exam'}… part ${info.done + 1} of ${info.total}`, 120000);
};
let impStart = 0;
window.onImportProgress = info => {
  const bar = $('#impBar'); if (!bar) return;
  if (!impStart) impStart = Date.now();
  const frac = Math.min(1, (info.index + (info.total ? info.done / info.total : 0)) / info.count);
  const pct = Math.round(frac * 100);
  bar.style.width = pct + '%';
  $('#impPct').textContent = pct + '%';
  $('#impFile').textContent = info.count > 1 ? `File ${info.index + 1} of ${info.count}: ${info.file}` : info.file;
  const secs = (Date.now() - impStart) / 1000;
  const eta = frac > 0.05 && frac < 1 ? ` · about ${Math.max(1, Math.round(secs / frac - secs))}s left` : '';
  $('#impProg').textContent = info.stage === 'Reading page' ? `Reading page ${info.done} of ${info.total}${eta}` : `${info.stage}…`;
};
async function importExam() {
  impStart = 0;
  modal(`<h2>Add exam</h2>
    <div id="impFile" style="font-weight:600;margin-bottom:8px">Choose one or more PDF files in the dialog…</div>
    <div class="pbar"><div id="impBar"></div></div>
    <div class="row" style="margin-top:6px"><span id="impProg" class="muted small">Waiting for file selection</span><span class="spacer"></span><b id="impPct">0%</b></div>
    <div class="muted small" style="margin-top:10px">The PDF is converted once and added to the shared library — everyone with access gets it automatically.</div>`);
  let r;
  try { r = await API.import_file(null); } catch (err) { r = { ok: false, errors: [String(err)] }; }
  closeModal();
  if (r.cancel) return;
  await refreshExams(); renderLibrary(S.libVendor);
  const lines = (r.added || []).map(a => `✔ ${esc(a.title)} — ${a.count} questions${a.shared ? ' · added to the shared library' : ''}${a.replaced?.length ? ` (replaced an older version)` : ''}`).concat((r.errors || []).map(x => `✖ ${esc(x)}`));
  await ask(r.ok ? 'Import complete' : 'Import failed', lines.join('<br>') || 'Nothing imported.', [{ label: 'OK', value: 1, cls: 'primary' }]);
}

function showSessions() {
  const rows = S.state.sessions.map((s, i) => {
    const answered = Object.keys(s.ans).length;
    return `<tr><td>${esc(s.title)}<div class="muted small">${esc(s.cfg.candidate || '')} · ${s.cfg.training ? 'Training' : 'Exam'} mode · ${fmtDate(s.updated)}</div></td>
      <td>${answered}/${s.order.length}</td><td>${fmtTime(s.elapsed)}</td>
      <td><button data-r="${i}" class="primary">Resume</button> <button data-d="${i}" class="danger">Delete</button></td></tr>`;
  }).join('');
  modal(`<h2>Saved sessions</h2><table class="list"><tr><th>Exam</th><th>Answered</th><th>Time</th><th></th></tr>${rows}</table>
    <div class="modal-actions"><button id="sClose">Close</button></div>`, m => {
    $('#sClose', m).onclick = closeModal;
    m.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { const s = S.state.sessions[+b.dataset.r]; closeModal(); await resumeSession(s); });
    m.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { S.state.sessions.splice(+b.dataset.d, 1); persist(); closeModal(); renderLibrary(); if (S.state.sessions.length) showSessions(); });
  });
}

/* ======================================================== START DIALOG */
function parseList(str) {
  const out = new Set();
  for (const part of String(str).split(/[\s,;]+/)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
  }
  return out;
}

async function openStartDialog(examId, preset) {
  const e = S.exams.find(x => x.id === examId);
  const nums = e.numbers; const min = Math.min(...nums), max = Math.max(...nums);
  const st = S.state.stats[examId] || {};
  const wrongCount = k => nums.filter(n => (st[n]?.wrong || 0) >= k).length;
  const last = S.state.settings.lastCfg || {};
  const c = Object.assign({ mode: 'all', count: Math.min(50, nums.length), from: min, to: max, list: '', wrongMin: 1, randQ: false, randA: true, training: true, explain: true, timer: true, minutes: 120, pass: 75 }, last, preset || {});
  modal(`<h2>Start: ${esc(e.title)}</h2>
    <div class="presets"><span class="muted small" style="align-self:center">Presets:</span>
      <button data-p="quick">${ico('zap')} Quick 10</button><button data-p="sim">${ico('clock')} Exam simulation</button>
      <button data-p="due">${ico('repeat')} Due for review (${dueList(e).length})</button><button data-p="weak">${ico('target')} Weak spots</button></div>
    <div class="opt-line">Candidate name: <input id="cName" style="flex:1" value="${esc(S.state.settings.candidate)}" placeholder="Your name"></div>
    <fieldset><legend>Questions</legend>
      <div class="opt-line"><label><input type="radio" name="qm" value="all"> All ${nums.length} questions</label></div>
      <div class="opt-line"><label><input type="radio" name="qm" value="random"> Take</label> <input id="cCount" type="number" min="1" max="${nums.length}" value="${c.count}"> random questions from the entire exam</div>
      <div class="opt-line"><label><input type="radio" name="qm" value="range"> Question range from</label> <input id="cFrom" type="number" min="${min}" max="${max}" value="${c.from}"> to <input id="cTo" type="number" min="${min}" max="${max}" value="${c.to}"></div>
      <div class="opt-line"><label><input type="radio" name="qm" value="list"> Specific questions</label> <input id="cList" placeholder="e.g. 1-10, 25, 40-45" style="flex:1" value="${esc(c.list)}"></div>
      <div class="opt-line"><label><input type="radio" name="qm" value="wrong"> Questions I answered incorrectly</label> <input id="cWrong" type="number" min="1" value="${c.wrongMin}"> or more times <span class="muted small" id="wrongInfo"></span></div>
      <div class="opt-line"><label><input type="radio" name="qm" value="marked"> Marked questions only</label> <span class="muted small">(${marks(examId).length} marked)</span></div>
      <div class="opt-line"><label><input type="radio" name="qm" value="unseen"> Questions I have never answered</label> <span class="muted small">(${nums.filter(n => !st[n]?.seen).length})</span></div>
      ${preset?.ids ? `<div class="opt-line"><label><input type="radio" name="qm" value="ids"> Selected set from Study view (${preset.ids.length})</label></div>` : ''}
    </fieldset>
    <fieldset><legend>Options</legend>
      <div class="opt-line"><label><input type="checkbox" id="cRandQ"> Randomize question order</label></div>
      <div class="opt-line"><label><input type="checkbox" id="cRandA"> Randomize answer order</label></div>
      <div class="hint">Questions whose options refer to each other ("all of the above", "both A and B") keep their original order.</div>
      <div class="opt-line"><label><input type="checkbox" id="cTrain"> Training mode</label> <span class="muted small">— check each answer immediately</span></div>
      <div class="opt-line" style="margin-left:24px"><label><input type="checkbox" id="cExpl"> Show explanation after checking</label></div>
      <div class="opt-line"><span>Passing score:</span> <input id="cPass" type="number" min="1" max="100" value="${c.pass}"> %</div>
    </fieldset>
    <fieldset><legend>Timer</legend>
      <div class="opt-line"><label><input type="checkbox" id="cTimer"> Timer on</label> <span class="spacer"></span> Time limit (minutes): <input id="cMin" type="number" min="1" value="${c.minutes}"></div>
    </fieldset>
    <div class="muted small" id="cCountInfo"></div>
    <div class="modal-actions"><button id="cCancel">Cancel</button><button id="cOk" class="primary">Start</button></div>`, m => {
    const radio = m.querySelector(`[name=qm][value=${preset?.ids ? 'ids' : c.mode}]`) || m.querySelector('[name=qm][value=all]');
    radio.checked = true;
    $('#cRandQ', m).checked = c.randQ; $('#cRandA', m).checked = c.randA; $('#cTrain', m).checked = c.training;
    $('#cExpl', m).checked = c.explain; $('#cTimer', m).checked = c.timer;
    const upd = () => {
      $('#wrongInfo', m).textContent = `(${wrongCount(+$('#cWrong', m).value || 1)} questions)`;
      $('#cExpl', m).disabled = !$('#cTrain', m).checked;
      $('#cMin', m).disabled = !$('#cTimer', m).checked;
      const cfg = readCfg(); const n = buildSet(e, cfg).length;
      $('#cCountInfo', m).textContent = `${n} question${n === 1 ? '' : 's'} selected.`;
      $('#cOk', m).disabled = n === 0;
    };
    const readCfg = () => ({
      mode: m.querySelector('[name=qm]:checked').value, count: +$('#cCount', m).value, from: +$('#cFrom', m).value, to: +$('#cTo', m).value,
      list: $('#cList', m).value, wrongMin: +$('#cWrong', m).value || 1, randQ: $('#cRandQ', m).checked, randA: $('#cRandA', m).checked,
      training: $('#cTrain', m).checked, explain: $('#cExpl', m).checked, timer: $('#cTimer', m).checked, minutes: +$('#cMin', m).value || 120,
      pass: +$('#cPass', m).value || 75, candidate: $('#cName', m).value.trim(), ids: preset?.ids,
    });
    m.querySelectorAll('input').forEach(i => i.addEventListener('input', upd));
    m.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { closeModal(); startPreset(examId, b.dataset.p); });
    upd();
    $('#cCancel', m).onclick = closeModal;
    $('#cOk', m).onclick = async () => {
      const cfg = readCfg();
      S.state.settings.candidate = cfg.candidate;
      const { ids, candidate, ...keep } = cfg; S.state.settings.lastCfg = keep;
      closeModal();
      await startSession(examId, cfg);
    };
  });
}

function buildSet(e, cfg) {
  const nums = e.numbers.slice();
  const st = S.state.stats[e.id] || {};
  let set;
  switch (cfg.mode) {
    case 'random': return shuffle(nums).slice(0, Math.max(1, Math.min(cfg.count || 1, nums.length)));
    case 'range': set = nums.filter(n => n >= Math.min(cfg.from, cfg.to) && n <= Math.max(cfg.from, cfg.to)); break;
    case 'list': { const l = parseList(cfg.list); set = nums.filter(n => l.has(n)); break; }
    case 'wrong': set = nums.filter(n => (st[n]?.wrong || 0) >= cfg.wrongMin); break;
    case 'marked': { const mk = marks(e.id); set = nums.filter(n => mk.includes(n)); break; }
    case 'unseen': set = nums.filter(n => !st[n]?.seen); break;
    case 'ids': set = nums.filter(n => cfg.ids.includes(n)); break;
    default: set = nums;
  }
  return cfg.randQ ? shuffle(set) : set;
}

/* ============================================================ SESSION */
async function startSession(examId, cfg) {
  const e = S.exams.find(x => x.id === examId);
  const ex = await loadExam(examId);
  const order = buildSet(e, cfg);
  const opt = {};
  for (const n of order) {
    const q = ex._map[n];
    if (q.interactive) {
      const idx = (q.interactive.items || []).map((_, i) => i);
      opt[n] = cfg.randA ? shuffleNew(idx) : idx;
      continue;
    }
    const keys = q.options.map(o => o.k);
    opt[n] = cfg.randA && !q.noShuffle ? shuffleNew(keys) : keys;
  }
  const sess = { id: uid(), examId, title: e.title, created: Date.now(), updated: Date.now(), cfg, order, opt, ans: {}, checked: {}, self: {}, scored: {}, idx: 0, elapsed: 0 };
  S.state.sessions.push(sess);
  persist();
  openSession(sess, ex);
}
async function resumeSession(sess) {
  const ex = await loadExam(sess.examId);
  openSession(sess, ex);
}
function openSession(sess, ex) {
  S.sess = sess; S.exam = ex; S.view = 'exam'; S.paused = false;
  document.body.classList.add('focus');
  renderExamShell();
  renderQuestion();
  if (!sess.review) {
    S.lastTick = Date.now();
    stopTick();
    S.tick = setInterval(onTick, 500);
  }
}
function syncSession() { if (S.sess && !S.sess.review) { S.sess.updated = Date.now(); persist(); } }

function onTick() {
  const s = S.sess; if (!s || S.paused) { S.lastTick = Date.now(); return; }
  const now = Date.now(), dt = (now - S.lastTick) / 1000; s.elapsed += dt; S.lastTick = now;
  if (dt > 0 && dt < 5) logTime(dt);
  updateTimer();
  if (s.cfg.timer && s.elapsed >= s.cfg.minutes * 60) {
    stopTick();
    ask("Time's up", 'The time limit has been reached. Your exam will now be graded.', [{ label: 'See results', value: 1, cls: 'primary' }]).then(() => finishSession());
  }
  if (Math.floor(s.elapsed) % 15 === 0) syncSession();
}
function updateTimer() {
  const s = S.sess; const el = $('#timer'); if (!el || !s) return;
  if (s.review) { el.textContent = 'Review'; return; }
  if (s.cfg.timer) { const left = s.cfg.minutes * 60 - s.elapsed; el.textContent = '⏱ ' + fmtTime(left); el.classList.toggle('low', left < 300); }
  else el.textContent = '⏱ ' + fmtTime(s.elapsed);
}

const curQ = () => S.exam._map[S.sess.order[S.sess.idx]];
const selfGraded = q => !q.interactive && (q.type === 'visual' || !q.answer.length);
const ixAnswers = q => q.interactive.kind === 'dragdrop' ? q.interactive.slots.map(x => x.answer) : q.interactive.rows.map(x => x.answer);
const ixNorm = x => String(x == null ? '' : x).toLowerCase().replace(/\s+/g, '');
/** fill-in answers ignore case and spaces; "a|b" lists accepted alternatives */
const ixEq = (q, x, v) => q.interactive.kind === 'fill' ? x != null && String(v).split('|').some(alt => ixNorm(alt) === ixNorm(x)) : x === v;
const ixCorrect = (q, a) => ixAnswers(q).filter((v, i) => ixEq(q, (a || [])[i], v)).length;
/** true / false / null(not determined yet) */
function resultOf(q, s) {
  if (selfGraded(q)) return s.self[q.n] === undefined ? null : s.self[q.n];
  const a = s.ans[q.n];
  if (q.interactive) {
    if (!a || !a.some(Boolean)) return null;
    return ixCorrect(q, a) === ixAnswers(q).length;
  }
  if (!a || !a.length) return null;
  return a.length === q.answer.length && a.every(k => q.answer.includes(k));
}
const revealed = (q, s) => !!(s.review || s.checked[q.n]);

function renderExamShell() {
  const s = S.sess;
  $('#view').innerHTML = `<div class="exam">
    <aside class="side ${S.state.settings.sideHidden ? 'collapsed' : ''}" id="side">
      <div class="side-head"><b>Questions</b> <span class="muted" id="ansCount"></span>
        <div class="legend"><span><i style="background:var(--sel);border:1px solid var(--accent)"></i>answered</span>
        ${s.cfg.training || s.review ? '<span><i style="background:var(--goodbg);border:1px solid var(--good)"></i>correct</span><span><i style="background:var(--badbg);border:1px solid var(--bad)"></i>wrong</span>' : ''}
        <span><i style="background:var(--warn);border-radius:50%"></i>marked</span></div>
        <div class="row" style="margin-top:8px"><select id="gridFilter" style="flex:1"><option value="all">Show all</option><option value="un">Unanswered</option><option value="mk">Marked</option>${s.cfg.training || s.review ? '<option value="ko">Wrong</option>' : ''}</select></div>
      </div>
      <div class="grid" id="grid"></div>
    </aside>
    <section class="qarea">
      <div class="progress"><div id="prog"></div></div>
      <div class="qscroll" id="qscroll"><div class="qwrap" id="qwrap"></div></div>
      <div class="bottombar">
        <button id="bSide" title="Toggle question list">☰</button>
        <button id="bPrev">◀ Previous</button>
        <button id="bMark">⚑ Mark</button>
        <button id="bNote" title="Personal note for this question (N)">${ico('pen')} Note</button>
        <button id="bSpeak" class="icon" title="Read the question aloud (R)">${ico('speaker')}</button>
        <span class="spacer"></span>
        <span class="kbd">A–J select · Enter next · M mark · N note · R read · right-click cross out · ? help</span>
        <span class="spacer"></span>
        <button id="bShow" class="${s.review ? 'hidden' : ''}">Show answer</button>
        <button id="bCheck" class="primary ${s.cfg.training && !s.review ? '' : 'hidden'}">Check</button>
        <button id="bNext" class="primary">Next ▶</button>
        <span style="width:10px"></span>
        ${s.review ? '<button id="bBack">Back to results</button>' : '<button id="bPause">⏸ Pause</button><button id="bEnd">End exam</button>'}
      </div>
    </section></div>`;
  setTopInfo(`<b style="color:var(--text)">${esc(s.title)}</b><span id="qpos"></span><span class="timer" id="timer"></span><span id="liveScore"></span>`);
  $('#bSide').onclick = () => { S.state.settings.sideHidden = !S.state.settings.sideHidden; $('#side').classList.toggle('collapsed'); persist(); };
  $('#bPrev').onclick = () => go(-1);
  $('#bNext').onclick = () => go(1);
  $('#bMark').onclick = () => { toggleMark(s.examId, curQ().n); renderQuestion(true); };
  $('#bNote').onclick = () => editNote(s.examId, curQ().n, () => renderQuestion(true));
  $('#bSpeak').onclick = () => speakQuestion(curQ());
  $('#bCheck').onclick = checkCurrent;
  $('#bShow').onclick = showAnswer;
  $('#gridFilter').onchange = renderGrid;
  if (s.review) $('#bBack').onclick = () => renderResults(S.reviewEntry);
  else {
    $('#bPause').onclick = pause;
    $('#bEnd').onclick = endExamPrompt;
  }
  updateTimer();
}

function go(d) {
  const s = S.sess;
  // Training mode: "Next" on an answered, unchecked question checks it first.
  // Correct -> move on immediately (cell turns green). Wrong -> stay and show the answer; next click moves on.
  if (d === 1 && s.cfg.training && !s.review) {
    const q = curQ();
    if (!revealed(q, s) && !selfGraded(q) && (s.ans[q.n] || []).length) {
      checkCurrent();
      if (resultOf(q, s) !== true) return;
      toast('✔ Correct', 900);
    }
  }
  const ni = s.idx + d;
  if (ni < 0) return;
  if (ni >= s.order.length) { if (!s.review) endExamPrompt(); return; }
  s.idx = ni; syncSession(); renderQuestion();
}
function jump(i) { S.sess.idx = i; syncSession(); renderQuestion(); }
function toggleStrike(n, k) {
  const s = S.sess; s.strike = s.strike || {};
  const a = s.strike[n] = s.strike[n] || [];
  const i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k);
  syncSession(); renderQuestion(true);
}

function renderGrid() {
  const s = S.sess; const g = $('#grid'); if (!g) return;
  const f = $('#gridFilter')?.value || 'all';
  const showRes = s.cfg.training || s.review;
  let html = '';
  s.order.forEach((n, i) => {
    const q = S.exam._map[n];
    const answered = (s.ans[n] && s.ans[n].length) || s.self[n] !== undefined;
    const r = revealed(q, s) ? resultOf(q, s) : null;
    const mk = isMarked(s.examId, n);
    if (f === 'un' && answered) return;
    if (f === 'mk' && !mk) return;
    if (f === 'ko' && !(showRes && revealed(q, s) && r !== true)) return;
    let cls = 'cell';
    if (showRes && revealed(q, s)) cls += r === true ? ' ok' : ' ko';
    else if (answered) cls += ' ans';
    if (mk) cls += ' mk';
    if (i === s.idx) cls += ' cur';
    html += `<div class="${cls}" data-i="${i}" title="Original question #${n}">${i + 1}</div>`;
  });
  g.innerHTML = html || '<div class="muted small" style="grid-column:1/-1">None</div>';
  g.querySelectorAll('.cell').forEach(c => c.onclick = () => jump(+c.dataset.i));
  const answeredCount = s.order.filter(n => (s.ans[n] && s.ans[n].length) || s.self[n] !== undefined).length;
  $('#ansCount').textContent = `${answeredCount}/${s.order.length} answered`;
  $('#prog').style.width = (answeredCount / s.order.length * 100) + '%';
  if (s.cfg.training && !s.review) {
    const checked = s.order.filter(n => s.checked[n]);
    const ok = checked.filter(n => resultOf(S.exam._map[n], s) === true).length;
    $('#liveScore').innerHTML = checked.length ? `✔ ${ok} / ${checked.length} <span class="muted">(${Math.round(ok / checked.length * 100)}%)</span>` : '';
  }
}

function renderQuestion(keepScroll) {
  const s = S.sess, q = curQ();
  if (!keepScroll && window.speechSynthesis) speechSynthesis.cancel();
  const keys = s.opt[q.n] || q.options.map(o => o.k);
  const sel = s.ans[q.n] || [];
  const rev = revealed(q, s);
  const multi = q.type === 'multi' || q.answer.length > 1;
  const byKey = Object.fromEntries(q.options.map(o => [o.k, o]));
  const disp = k => LETTERS[keys.indexOf(k)];
  let html = `<div class="qhead"><span class="qn">Question ${s.idx + 1}</span><span>of ${s.order.length}</span>
    <span class="muted">· original #${q.n}</span>
    ${isMarked(s.examId, q.n) ? '<span class="pill warn">⚑ Marked</span>' : ''}
    ${(() => { const st = qStats(s.examId, q.n); return st.seen ? `<span class="muted small">· history: ${st.ok}✔ ${st.wrong}✖</span>` : ''; })()}</div>
    <div class="stem">${segsHtml(q.stem)}</div>`;
  if (q.interactive) html += interactiveHtml(q, s, rev);
  if (q.options.length) {
    if (multi) html += `<div class="choose">Select ${q.answer.length || 'all that apply'}.</div>`;
    html += '<div class="opts">' + keys.map((k, i) => {
      const o = byKey[k];
      let cls = 'opt' + (multi ? ' multi' : '');
      if (rev) {
        cls += ' locked';
        if (q.answer.includes(k)) cls += ' right';
        else if (sel.includes(k)) cls += ' wrong';
      } else if (sel.includes(k)) cls += ' sel';
      if (!rev && (s.strike?.[q.n] || []).includes(k)) cls += ' struck';
      return `<div class="${cls}" data-k="${k}" title="Right-click to cross out"><div class="key">${LETTERS[i]}</div><div class="txt">${esc(o.v)}${(o.imgs || []).map(src => `<img src="${src}" alt="option ${LETTERS[i]}">`).join('')}</div></div>`;
    }).join('') + '</div>';
  }
  if (rev || (selfGraded(q) && s.checked[q.n])) {
    if (selfGraded(q)) {
      if (q.answerParts?.length) html += `<div class="explain"><h4>Answer</h4>${segsHtml(q.answerParts)}</div>`;
      if (!q.answer.length && q.options.length) html += `<div class="verdict info">The source file has no answer key for this question — read the explanation and grade yourself.</div>`;
      else if (q.answer.length) html += `<div class="verdict info">Correct answer: ${q.answer.map(disp).join(', ')}</div>`;
      if (!s.review) html += `<div class="row" style="margin-top:12px"><span>How did you do?</span>
        <button id="sgOk" class="${s.self[q.n] === true ? 'on' : ''}">✔ I got it right</button>
        <button id="sgKo" class="${s.self[q.n] === false ? 'on' : ''}">✖ I got it wrong</button></div>`;
      else if (s.self[q.n] !== undefined) html += `<div class="verdict ${s.self[q.n] ? 'good' : 'bad'}">Self-graded: ${s.self[q.n] ? 'right' : 'wrong'}</div>`;
    } else {
      const r = resultOf(q, s);
      if (q.interactive && q.interactive.kind === 'fill') {
        html += r === true ? `<div class="verdict good">✔ Correct</div>`
          : `<div class="verdict bad">${r === null ? 'Not answered' : '✖ Incorrect'} — correct answer: <b>${esc(String(ixAnswers(q)[0]).split('|')[0])}</b></div>`;
      } else if (q.interactive) {
        const tot = ixAnswers(q).length, ok = ixCorrect(q, s.ans[q.n]);
        html += r === true ? `<div class="verdict good">✔ Correct — ${tot} of ${tot}</div>`
          : `<div class="verdict bad">${r === null ? 'Not answered' : `✖ ${ok} of ${tot} correct`} — the correct answers are shown in green</div>`;
      } else html += r === true ? `<div class="verdict good">✔ Correct</div>`
        : `<div class="verdict bad">${r === null ? 'Not answered' : '✖ Incorrect'} — correct answer: ${q.answer.map(disp).join(', ')}</div>`;
    }
    const showExp = s.review || !s.cfg.training || s.cfg.explain || s.showExp;
    if (q.explanation?.length && showExp) html += `<div class="explain"><h4>Explanation</h4>${segsHtml(q.explanation)}</div>`;
  } else if (selfGraded(q) && !s.review) {
    html += `<div class="verdict info">${q.options.length ? 'No answer key in the source for this question.' : 'This is a drag-and-drop / hotspot style question. Work it out, then reveal the answer and grade yourself.'}</div>`;
  }
  const note = getNote(s.examId, q.n);
  if (note) html += `<div class="note-box" id="noteBox"><h4>📝 My note</h4>${esc(note)}</div>`;
  $('#qwrap').innerHTML = html;
  if (!keepScroll) $('#qscroll').scrollTop = 0;
  if ($('#noteBox')) $('#noteBox').onclick = () => editNote(s.examId, q.n, () => renderQuestion(true));
  $('#bNote').classList.toggle('on', !!note);

  $('#qwrap').querySelectorAll('.opt:not(.locked)').forEach(el => {
    el.onclick = () => toggleOpt(el.dataset.k);
    el.oncontextmenu = ev => { ev.preventDefault(); toggleStrike(q.n, el.dataset.k); };
  });
  if (q.interactive && !rev) bindInteractive(q, s);
  const sOk = $('#sgOk'), sKo = $('#sgKo');
  if (sOk) sOk.onclick = () => selfGrade(true);
  if (sKo) sKo.onclick = () => selfGrade(false);

  $('#qpos').textContent = `Q ${s.idx + 1}/${s.order.length}`;
  $('#bPrev').disabled = s.idx === 0;
  $('#bNext').textContent = s.idx === s.order.length - 1 ? (s.review ? 'Next ▶' : 'Finish ✓') : 'Next ▶';
  if (s.review) $('#bNext').disabled = s.idx === s.order.length - 1;
  $('#bMark').classList.toggle('on', isMarked(s.examId, q.n));
  const bc = $('#bCheck'), bs = $('#bShow');
  if (bc) bc.disabled = rev || selfGraded(q) || !sel.length;
  if (bs) bs.disabled = rev;
  renderGrid();
}

function toggleOpt(k) {
  const s = S.sess, q = curQ();
  if (revealed(q, s)) return;
  const multi = q.type === 'multi' || q.answer.length > 1;
  let a = (s.ans[q.n] || []).slice();
  if (multi) {
    a = a.includes(k) ? a.filter(x => x !== k) : a.concat(k);
    const need = q.answer.length;
    if (need && a.length > need) a.shift(); // keep the most recent selections
  } else a = a[0] === k ? [] : [k];
  if (a.length) s.ans[q.n] = a; else delete s.ans[q.n];
  syncSession(); renderQuestion(true);
}
function score(q) {
  // record result once per session
  const s = S.sess;
  if (s.scored[q.n]) return;
  const r = resultOf(q, s);
  if (r === null) return;
  s.scored[q.n] = true; recordResult(s.examId, q.n, r);
}
function checkCurrent() {
  const s = S.sess, q = curQ();
  if (revealed(q, s) || selfGraded(q) || !(s.ans[q.n] || []).length) return;
  s.checked[q.n] = true; score(q); sfx(resultOf(q, s) === true); syncSession(); renderQuestion(true);
}
function showAnswer() {
  const s = S.sess, q = curQ();
  if (revealed(q, s)) return;
  s.checked[q.n] = true;
  if (!selfGraded(q)) { if (!(s.ans[q.n] || []).length) s.ans[q.n] = []; score(q); if (resultOf(q, s) === null) { s.scored[q.n] = true; recordResult(s.examId, q.n, false); } }
  s.showExp = true; syncSession(); renderQuestion(true); s.showExp = false;
}
function selfGrade(ok) {
  const s = S.sess, q = curQ();
  const had = s.self[q.n];
  s.self[q.n] = ok;
  if (had !== ok) sfx(ok);
  if (had === undefined) score(q);
  else if (had !== ok) { const st = S.state.stats[s.examId][q.n]; if (ok) { st.ok++; st.wrong--; } else { st.ok--; st.wrong++; } }
  syncSession(); renderQuestion(true);
}

function pause() {
  S.paused = true;
  const div = document.createElement('div'); div.className = 'paused';
  div.innerHTML = `<div style="font-size:1.4em">⏸ Paused</div><div class="muted">The timer is stopped.</div><button class="primary" id="bResume">Resume</button>`;
  $('.qarea').appendChild(div);
  $('#bResume').onclick = () => { S.paused = false; S.lastTick = Date.now(); div.remove(); };
}

async function endExamPrompt() {
  const s = S.sess;
  const unanswered = s.order.filter(n => !((s.ans[n] && s.ans[n].length) || s.self[n] !== undefined)).length;
  const v = await ask('End exam', `${unanswered ? `<b>${unanswered}</b> question${unanswered > 1 ? 's are' : ' is'} still unanswered.<br>` : ''}What would you like to do?`, [
    { label: 'Continue exam', value: 'cont' },
    { label: 'Save & quit', value: 'save' },
    { label: 'Quit without saving', value: 'discard', cls: 'danger' },
    { label: 'Finish & grade', value: 'finish', cls: 'primary' },
  ]);
  if (v === 'save') { syncSession(); persist(true); toast('Session saved — resume it from the dashboard'); renderHome(); }
  else if (v === 'discard') { S.state.sessions = S.state.sessions.filter(x => x.id !== s.id); persist(true); renderHome(); }
  else if (v === 'finish') finishSession();
}

function finishSession() {
  const s = S.sess; stopTick();
  const qs = s.order.map(n => S.exam._map[n]);
  // exam mode: record every answered question now
  for (const q of qs) score(q);
  const graded = qs.filter(q => !(selfGraded(q) && s.self[q.n] === undefined));
  const correct = graded.filter(q => resultOf(q, s) === true).length;
  const pct = graded.length ? Math.round(correct / graded.length * 100) : 0;
  const entry = {
    id: uid(), examId: s.examId, title: s.title, date: Date.now(), candidate: s.cfg.candidate || '', training: s.cfg.training,
    total: qs.length, graded: graded.length, correct, pct, pass: s.cfg.pass, passed: pct >= s.cfg.pass, duration: Math.round(s.elapsed),
    wrong: graded.filter(q => resultOf(q, s) !== true).map(q => q.n),
    sess: { order: s.order, opt: s.opt, ans: s.ans, self: s.self, cfg: s.cfg },
  };
  S.state.history.push(entry);
  if (S.state.history.length > 300) S.state.history.shift();
  S.state.sessions = S.state.sessions.filter(x => x.id !== s.id);
  if (s.cfg.smart) S.state.flags.review = true;
  if (!entry.training && entry.passed) S.state.flags.pass = true;
  if (entry.pct === 100 && entry.graded >= 10) S.state.flags.perfect = true;
  persist(true);
  renderResults(entry).then(() => {
    if (entry.passed || entry.pct >= 90) celebrate();
    if (entry.training && entry.wrong.length) offerRetry(entry);
  });
}

/* ============================================================ RESULTS */
async function renderResults(entry, tab = 'all') {
  enterPage('results', 'library'); S.reviewEntry = entry;
  const ex = await loadExam(entry.examId); S.exam = ex;
  const s = entry.sess;
  setTopInfo(`<b style="color:var(--text)">${esc(entry.title)}</b><span>Results</span>`);
  const col = entry.passed ? 'var(--good)' : 'var(--bad)';
  const rows = s.order.map((n, i) => {
    const q = ex._map[n]; if (!q) return '';
    const keys = s.opt[n] || q.options.map(o => o.k); const disp = k => LETTERS[keys.indexOf(k)];
    const fake = { ans: s.ans, self: s.self };
    const r = resultOf(q, fake);
    const sg = selfGraded(q);
    if (tab === 'wrong' && r === true) return '';
    if (tab === 'marked' && !isMarked(entry.examId, n)) return '';
    const text = (q.stem.find(x => x.t === 'text')?.v || '(exhibit)').slice(0, 110);
    let yours = sg ? (r === null ? '–' : r ? 'self: right' : 'self: wrong') : ((s.ans[n] || []).map(disp).join(', ') || '–');
    let corr = sg && !q.answer.length ? 'see answer' : q.answer.map(disp).join(', ');
    if (q.interactive) { const tot = ixAnswers(q).length; yours = r === null ? '–' : `${ixCorrect(q, s.ans[n])} of ${tot} right`; corr = 'open to review'; }
    return `<tr class="click" data-i="${i}"><td>${i + 1}</td><td class="muted">#${n}</td><td>${esc(text)}${text.length >= 110 ? '…' : ''}</td><td>${esc(yours)}</td><td>${esc(corr)}</td>
      <td>${r === true ? '<span class="pill good">✔</span>' : r === null && sg ? '<span class="pill warn">ungraded</span>' : '<span class="pill bad">✖</span>'}</td></tr>`;
  }).join('');
  $('#view').innerHTML = `<div class="results"><div style="max-width:1100px;margin:0 auto">
    <div class="score-box ${entry.passed ? 'pass' : 'fail'} fade-in">
      <div class="ring" style="background:conic-gradient(${col} ${entry.pct * 3.6}deg, var(--line) 0)"><div><b>${entry.pct}%</b><span class="muted small">score</span></div></div>
      <div style="flex:1;min-width:240px">
        <div style="font-size:1.5em;font-weight:700;color:${col}">${entry.passed ? 'PASSED' : 'FAILED'}</div>
        <div>${entry.correct} correct out of ${entry.graded} graded questions${entry.graded < entry.total ? ` <span class="muted">(${entry.total - entry.graded} ungraded)</span>` : ''}</div>
        <div class="res-chips"><span class="pill good">✔ ${entry.correct} correct</span><span class="pill bad">✖ ${entry.graded - entry.correct} wrong</span>${entry.graded < entry.total ? `<span class="pill warn">${entry.total - entry.graded} ungraded</span>` : ''}<span class="pill info">${ico('clock')} ${fmtTime(entry.duration)}</span></div>
        <div class="muted" style="margin-top:6px">Passing score ${entry.pass}% · Time ${fmtTime(entry.duration)} · ${entry.training ? 'Training' : 'Exam'} mode${entry.candidate ? ' · ' + esc(entry.candidate) : ''} · ${fmtDate(entry.date)}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button class="primary" id="rReview">Review answers</button>
        <button id="rRetake" ${entry.wrong.length ? '' : 'disabled'}>Retake the ${entry.wrong.length} missed</button>
        <button id="rLib">Back to dashboard</button>
      </div>
    </div>
    <div class="tabs"><button data-t="all" class="${tab === 'all' ? 'on' : ''}">All</button><button data-t="wrong" class="${tab === 'wrong' ? 'on' : ''}">Incorrect</button><button data-t="marked" class="${tab === 'marked' ? 'on' : ''}">Marked</button></div>
    <div class="tbl-wrap"><table class="list"><tr><th>#</th><th>Orig.</th><th>Question</th><th>Your answer</th><th>Correct</th><th></th></tr>${rows || '<tr><td colspan="6" class="muted">Nothing here.</td></tr>'}</table></div>
  </div></div>`;
  $('#view').querySelectorAll('[data-t]').forEach(b => b.onclick = () => renderResults(entry, b.dataset.t));
  $('#view').querySelectorAll('tr[data-i]').forEach(tr => tr.onclick = () => openReview(entry, +tr.dataset.i));
  $('#rReview').onclick = () => openReview(entry, 0);
  $('#rLib').onclick = renderHome;
  $('#rRetake').onclick = () => offerRetry(entry);
}
function openReview(entry, idx) {
  const s = entry.sess;
  const sess = { review: true, examId: entry.examId, title: entry.title, cfg: s.cfg, order: s.order, opt: s.opt, ans: s.ans, self: s.self, checked: {}, scored: {}, idx, elapsed: entry.duration };
  openSession(sess, S.exam);
}

/* ============================================================ HISTORY */
function renderHistory(examId) {
  enterPage('history', 'library');
  const e = S.exams.find(x => x.id === examId);
  const hist = S.state.history.filter(h => h.examId === examId).slice().reverse();
  setTopInfo(`<b style="color:var(--text)">${esc(e.title)}</b><span>History</span>`);
  const rows = hist.map(h => `<tr class="click" data-id="${h.id}"><td>${fmtDate(h.date)}</td><td>${esc(h.candidate)}</td><td>${h.training ? 'Training' : 'Exam'}</td>
    <td>${h.total}</td><td>${h.correct}/${h.graded}</td><td><b>${h.pct}%</b></td><td>${h.passed ? '<span class="pill good">PASS</span>' : '<span class="pill bad">FAIL</span>'}</td><td>${fmtTime(h.duration)}</td></tr>`).join('');
  // per-question weak spots
  const st = S.state.stats[examId] || {};
  const weak = Object.entries(st).filter(([, v]) => v.wrong).sort((a, b) => (b[1].wrong - b[1].ok) - (a[1].wrong - a[1].ok)).slice(0, 15);
  $('#view').innerHTML = `<div class="lib"><div style="max-width:1100px;margin:0 auto">
    <div class="row"><h1>History</h1><span class="spacer"></span><button id="hBack">◀ Library</button></div>
    ${hist.length ? `<div class="w" style="margin:14px 0">${scoreChart(hist.slice().reverse(), 220, 1200)}</div><table class="list" style="margin-top:12px"><tr><th>Date</th><th>Candidate</th><th>Mode</th><th>Questions</th><th>Correct</th><th>Score</th><th></th><th>Time</th></tr>${rows}</table>` : '<div class="empty">No finished attempts yet.</div>'}
    ${weak.length ? `<h1 style="margin-top:26px">Weakest questions</h1><table class="list"><tr><th>Question</th><th>Right</th><th>Wrong</th><th>Text</th></tr>
      ${weak.map(([n, v]) => `<tr><td>#${n}</td><td>${v.ok}</td><td>${v.wrong}</td><td class="muted small" data-q="${n}"></td></tr>`).join('')}</table>
      <div class="row" style="margin-top:10px"><button class="primary" id="hWeak">Practice questions missed at least once</button></div>` : ''}
  </div></div>`;
  $('#hBack').onclick = renderLibrary;
  $('#view').querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => renderResults(S.state.history.find(h => h.id === tr.dataset.id)));
  if ($('#hWeak')) $('#hWeak').onclick = () => openStartDialog(examId, { mode: 'wrong', wrongMin: 1 });
  if (weak.length) loadExam(examId).then(ex => $('#view').querySelectorAll('[data-q]').forEach(td => { const q = ex._map[td.dataset.q]; td.textContent = (q?.stem.find(x => x.t === 'text')?.v || '').slice(0, 120); }));
}

/* ============================================================== STUDY */
async function renderStudy(examId) {
  enterPage('study', 'library');
  const e = S.exams.find(x => x.id === examId);
  $('#view').innerHTML = `<div class="study"><div class="empty"><div class="spinner"></div>Loading…</div></div>`;
  const ex = await loadExam(examId);
  setTopInfo(`<b style="color:var(--text)">${esc(e.title)}</b><span>Study mode</span>`);
  $('#view').innerHTML = `<div class="study"><div style="max-width:980px;margin:0 auto 14px" class="row study-bar">
      <button id="stBack">◀ Library</button>
      <input id="stSearch" placeholder="Search questions, options, explanations…" style="flex:1;min-width:220px">
      <select id="stFilter"><option value="all">All questions</option><option value="wrong">Missed at least once</option><option value="marked">Marked</option><option value="unseen">Never answered</option></select>
      <label><input type="checkbox" id="stHide"> Hide answers</label>
      <button id="stPractice" class="primary">Practice these</button>
    </div><div id="stInfo" class="muted small" style="max-width:980px;margin:0 auto 10px"></div><div id="stList"></div></div>`;
  const textOf = q => [...q.stem, ...q.explanation].filter(x => x.t === 'text').map(x => x.v).concat(q.options.map(o => o.v)).join(' ').toLowerCase();
  let current = [];
  const draw = () => {
    const term = $('#stSearch').value.trim().toLowerCase();
    const f = $('#stFilter').value, hide = $('#stHide').checked;
    const st = S.state.stats[examId] || {};
    current = ex.questions.filter(q => {
      if (f === 'wrong' && !st[q.n]?.wrong) return false;
      if (f === 'marked' && !isMarked(examId, q.n)) return false;
      if (f === 'unseen' && st[q.n]?.seen) return false;
      return !term || textOf(q).includes(term);
    });
    const hl = t => { let h = esc(t); if (term) { const re = new RegExp(esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); h = h.replace(re, m => `<mark>${m}</mark>`); } return h; };
    const segs = segsArr => (segsArr || []).map(sg => sg.t === 'img' ? `<img class="seg-img" src="${sg.v}" loading="lazy">` : sg.v.split('\n').map(p => `<p>${hl(p)}</p>`).join('')).join('');
    $('#stInfo').textContent = `${current.length} of ${ex.questions.length} questions`;
    $('#stList').innerHTML = current.slice(0, 400).map(q => {
      const s2 = st[q.n];
      return `<div class="qcard"><div class="qhead"><span class="qn">Question ${q.n}</span>${s2 ? `<span class="muted small">${s2.ok}✔ ${s2.wrong}✖</span>` : ''}
        <span class="spacer"></span><button class="icon ${isMarked(examId, q.n) ? 'on' : ''}" data-mk="${q.n}">⚑</button></div>
        <div class="stem">${segs(q.stem)}</div>
        ${getNote(examId, q.n) ? `<div class="note-box" style="cursor:default"><h4>📝 My note</h4>${hl(getNote(examId, q.n))}</div>` : ''}
        ${q.options.map(o => `<div style="margin:3px 0;${!hide && q.answer.includes(o.k) ? 'color:var(--good);font-weight:600' : ''}"><b>${o.k}.</b> ${hl(o.v)}${(o.imgs || []).map(src => `<img class="seg-img" src="${src}" loading="lazy">`).join('')}</div>`).join('')}
        <details ${hide ? '' : 'open'}><summary class="muted small" style="cursor:pointer;margin-top:8px">Answer &amp; explanation</summary>
          ${q.answer.length ? `<div class="ans-line">Answer: ${q.answer.join(', ')}</div>` : ''}
          ${q.interactive ? `<div class="explain"><h4>Answer</h4>${(q.interactive.slots || q.interactive.rows).map(x => `<p>${hl(x.label)} → <b style="color:var(--good)">${hl(x.answer)}</b></p>`).join('')}</div>` : ''}
          ${q.answerParts?.length ? `<div class="explain"><h4>Answer</h4>${segs(q.answerParts)}</div>` : ''}
          ${q.explanation?.length ? `<div class="explain"><h4>Explanation</h4>${segs(q.explanation)}</div>` : ''}
        </details></div>`;
    }).join('') + (current.length > 400 ? '<div class="muted" style="text-align:center">Refine the search to see more…</div>' : '');
    $('#stList').querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { toggleMark(examId, +b.dataset.mk); b.classList.toggle('on'); });
  };
  let t; $('#stSearch').oninput = () => { clearTimeout(t); t = setTimeout(draw, 200); };
  $('#stFilter').onchange = draw; $('#stHide').onchange = draw;
  $('#stBack').onclick = renderLibrary;
  $('#stPractice').onclick = () => { if (current.length) openStartDialog(examId, { ids: current.map(q => q.n), mode: 'ids' }); };
  draw();
}

/* ============================================================ KEYBOARD */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('#lightbox').classList.contains('hidden')) { $('#lightbox').classList.add('hidden'); return; }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (!$('#modalBack').classList.contains('hidden')) return;
  if (e.key === '?' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { showShortcuts(); return; }
  if (S.view === 'flash') { flashKey(e); return; }
  if (S.view !== 'exam' || !S.sess || S.paused) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const s = S.sess, q = curQ();
  const keys = s.opt[q.n] || q.options.map(o => o.k);
  const k = e.key.toUpperCase();
  if (k === 'R') { speakQuestion(q); return; }
  let i = -1;
  if (/^[1-9]$/.test(k)) i = +k - 1;
  else if (/^[A-J]$/.test(k) && k !== 'M') i = LETTERS.indexOf(k);
  if (i >= 0 && i < keys.length && !q.interactive) { toggleOpt(keys[i]); e.preventDefault(); return; }
  if (k === 'M') { $('#bMark').click(); return; }
  if (k === 'N' && !s.review) { e.preventDefault(); $('#bNote').click(); return; }
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(1); e.preventDefault(); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(-1); e.preventDefault(); }
  else if (e.key === 'Enter') {
    e.preventDefault();
    go(1);
  }
});

/* ===================================================== DRAG & DROP / HOTSPOT */
function interactiveHtml(q, s, rev) {
  const it = q.interactive;
  const a = s.ans[q.n] || [];
  const mark = (i) => !rev ? '' : (ixEq(q, a[i], ixAnswers(q)[i]) ? ' right' : ' wrong');
  const fix = (i) => rev && !ixEq(q, a[i], ixAnswers(q)[i]) ? `<div class="ix-fix">✔ ${esc(String(ixAnswers(q)[i]).split('|')[0])}</div>` : '';
  if (it.kind === 'fill') {
    return `<div class="hs">${it.rows.map((row, i) => `<div class="hs-row"><div class="hs-label">${esc(row.label || 'Answer')}</div>
      <div class="ix-selwrap"><input class="fill-in${mark(i)}" data-row="${i}" type="text" autocomplete="off" spellcheck="false"
        placeholder="Type your answer" value="${esc(a[i] || '')}" ${rev ? 'disabled' : ''}>${fix(i)}</div></div>`).join('')}
      ${rev ? '' : '<div class="muted small dd-tip">Type the answer, then press Enter or Next.</div>'}</div>`;
  }
  if (it.kind === 'dragdrop') {
    const autoNote = it.auto ? `<div class="muted small" style="margin:-2px 0 8px">⚙ Built automatically from the answer in the PDF's explanation — the original picture is above.</div>` : '';
    const order = s.opt[q.n] && s.opt[q.n].length === it.items.length ? s.opt[q.n] : it.items.map((_, i) => i);
    const pool = order.filter(i => it.reuse || !a.includes(it.items[i]));
    const chip = (text, extra = '') => `<div class="chip${S.pick === text ? ' picked' : ''}" ${rev ? '' : 'draggable="true"'} data-text="${esc(text)}" ${extra}>${esc(text)}</div>`;
    return `${autoNote}<div class="dd">
      <div class="dd-pool" data-pool="1"><div class="dd-h">${esc(it.title || 'Items')}</div>
        ${pool.map(i => chip(it.items[i])).join('') || '<div class="muted small">All items placed</div>'}
        ${rev ? '' : `<div class="muted small dd-tip">Drag an item onto a box — or click an item, then click a box. Click a filled box to clear it.${it.reuse ? ' Items can be used more than once.' : ''}</div>`}
      </div>
      <div class="dd-area"><div class="dd-h">${esc(it.slotTitle || 'Answer area')}</div>
        ${it.slots.map((sl, i) => `<div class="dd-row"><div class="dd-label">${esc(sl.label)}</div>
          <div class="dd-cell"><div class="dd-slot${a[i] ? ' filled' : ''}${mark(i)}" data-slot="${i}">${a[i] ? chip(a[i], `data-from="${i}"`) : '<span class="ph">Drop here</span>'}</div>${fix(i)}</div></div>`).join('')}
      </div></div>`;
  }
  // hotspot
  return `<div class="hs">${it.rows.map((row, i) => {
    const ctl = it.style === 'tf'
      ? `<div class="hs-tf">${row.choices.map(c => {
          let cls = 'hs-btn';
          if (rev) { if (c === row.answer) cls += ' right'; else if (a[i] === c) cls += ' wrong'; }
          else if (a[i] === c) cls += ' sel';
          return `<button class="${cls}" data-row="${i}" data-val="${esc(c)}" ${rev ? 'disabled' : ''}>${esc(c)}</button>`;
        }).join('')}</div>`
      : `<div class="ix-selwrap"><select class="hs-sel${mark(i)}" data-row="${i}" ${rev ? 'disabled' : ''}>
          <option value="">— select —</option>${row.choices.map(c => `<option ${a[i] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>${fix(i)}</div>`;
    return `<div class="hs-row"><div class="hs-label">${esc(row.label)}</div>${ctl}</div>`;
  }).join('')}</div>`;
}

function setIx(q, i, val) {
  const s = S.sess;
  const n = (q.interactive.slots || q.interactive.rows).length;
  const a = Array.from({ length: n }, (_, k) => (s.ans[q.n] || [])[k] || null);
  a[i] = val;
  if (a.some(Boolean)) s.ans[q.n] = a; else delete s.ans[q.n];
  syncSession(); renderQuestion(true);
}

function bindInteractive(q, s) {
  const it = q.interactive, root = $('#qwrap');
  if (it.kind === 'fill') {
    root.querySelectorAll('.fill-in').forEach(inp => {
      const save = () => {
        const n = it.rows.length, i = +inp.dataset.row;
        const a = Array.from({ length: n }, (_, k) => (s.ans[q.n] || [])[k] || null);
        a[i] = inp.value.trim() || null;
        if (a.some(Boolean)) s.ans[q.n] = a; else delete s.ans[q.n];
        syncSession();
      };
      inp.oninput = save;
      inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); inp.blur(); go(1); } };
    });
    const first = root.querySelector('.fill-in:not([disabled])');
    if (first && !first.value) setTimeout(() => first.focus(), 0);
    return;
  }
  if (it.kind === 'hotspot') {
    root.querySelectorAll('.hs-btn').forEach(b => b.onclick = () => {
      const i = +b.dataset.row; const cur = (s.ans[q.n] || [])[i];
      setIx(q, i, cur === b.dataset.val ? null : b.dataset.val);
    });
    root.querySelectorAll('.hs-sel').forEach(sel => sel.onchange = () => setIx(q, +sel.dataset.row, sel.value || null));
    return;
  }
  const place = (text, slot, from) => {
    const n = it.slots.length;
    const a = Array.from({ length: n }, (_, k) => (s.ans[q.n] || [])[k] || null);
    if (from !== undefined && from !== null && from !== slot) a[from] = a[slot]; // moving between boxes swaps them
    if (!it.reuse) for (let k = 0; k < n; k++) if (k !== slot && a[k] === text) a[k] = null;
    a[slot] = text;
    S.pick = null;
    if (a.some(Boolean)) s.ans[q.n] = a; else delete s.ans[q.n];
    syncSession(); renderQuestion(true);
  };
  root.querySelectorAll('.chip[draggable]').forEach(c => {
    c.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ text: c.dataset.text, from: c.dataset.from === undefined ? null : +c.dataset.from }));
      e.dataTransfer.effectAllowed = 'move';
      setTimeout(() => c.classList.add('dragging'), 0);
    });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
    c.addEventListener('click', e => {
      if (c.dataset.from !== undefined) return; // clicks on placed chips are handled by the slot
      e.stopPropagation();
      S.pick = S.pick === c.dataset.text ? null : c.dataset.text;
      renderQuestion(true);
    });
  });
  root.querySelectorAll('.dd-slot').forEach(sl => {
    sl.addEventListener('dragover', e => { e.preventDefault(); sl.classList.add('over'); });
    sl.addEventListener('dragleave', () => sl.classList.remove('over'));
    sl.addEventListener('drop', e => {
      e.preventDefault(); sl.classList.remove('over');
      try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); place(d.text, +sl.dataset.slot, d.from); } catch { /* ignore foreign drops */ }
    });
    sl.addEventListener('click', () => {
      const i = +sl.dataset.slot;
      if (S.pick) place(S.pick, i, null);
      else if ((s.ans[q.n] || [])[i]) setIx(q, i, null);
    });
  });
  const pool = root.querySelector('[data-pool]');
  pool.addEventListener('dragover', e => e.preventDefault());
  pool.addEventListener('drop', e => {
    e.preventDefault();
    try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); if (d.from !== null) setIx(q, d.from, null); } catch { /* ignore */ }
  });
}

/* ===================================================== RETRY WRONG QUESTIONS */
async function offerRetry(entry) {
  const n = entry.wrong.length;
  const v = await ask('Answer the wrong questions again?',
    `You missed <b>${n}</b> question${n > 1 ? 's' : ''} (wrong or not answered) out of ${entry.total}.<br>Would you like to answer ${n > 1 ? 'them' : 'it'} again now?`, [
      { label: 'Not now', value: 'no' },
      { label: 'Change settings…', value: 'dialog' },
      { label: `Retry the ${n} wrong now`, value: 'go', cls: 'primary' },
    ]);
  if (v === 'go') {
    const prev = entry.sess.cfg || {};
    await startSession(entry.examId, Object.assign({}, prev, { mode: 'ids', ids: entry.wrong.slice(), training: true, randQ: true }));
  } else if (v === 'dialog') openStartDialog(entry.examId, { ids: entry.wrong, mode: 'ids' });
}
