/* Dumps Player — dashboard, smart review, flashcards, statistics, settings, palette, notes, effects */
'use strict';

/* ================================================================ ICONS */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  repeat: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  cards: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  flame: '<path d="M12 22c4.4 0 7-3 7-7 0-4.5-4-7-5-11-2.5 2-4 4.5-4 7.5-1.2-.8-2-2-2.3-3.5C6 9.6 5 12 5 15c0 4 2.6 7 7 7z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  brain: '<path d="M9.5 3A2.5 2.5 0 0 0 7 5.5v.3A3 3 0 0 0 4.5 9a3 3 0 0 0 .5 5.6V15a3 3 0 0 0 3 3 2.5 2.5 0 0 0 4 1.5V4.5A2.5 2.5 0 0 0 9.5 3z"/><path d="M14.5 3A2.5 2.5 0 0 1 17 5.5v.3A3 3 0 0 1 19.5 9a3 3 0 0 1-.5 5.6V15a3 3 0 0 1-3 3 2.5 2.5 0 0 1-4 1.5"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  speaker: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9.5a3.5 3.5 0 0 1-.5 8z"/>',
  key: '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8.5-8.5M17 4l2 2M15 6l2 2"/>',
};
const ico = name => `<svg class="ico" viewBox="0 0 24 24">${ICONS[name] || ''}</svg>`;
document.querySelectorAll('.ico-slot').forEach(el => { el.innerHTML = ico(el.dataset.ico); });

const ACCENTS = {
  blue: ['#5b8cff', '#3f6fe6', '91, 140, 255'],
  violet: ['#8b5cf6', '#7342e8', '139, 92, 246'],
  emerald: ['#10b981', '#0b9a6c', '16, 185, 129'],
  cyan: ['#06b6d4', '#0596b0', '6, 182, 212'],
  rose: ['#f43f5e', '#dc2647', '244, 63, 94'],
  amber: ['#f59e0b', '#d98506', '245, 158, 11'],
};

/* ============================================================ NAV */
function renderNav(active) {
  const due = S.exams.reduce((a, e) => a + dueList(e).length, 0);
  const item = (k, icon, label, extra = '') => `<a data-nav="${k}" class="${active === k ? 'on' : ''}" title="${label}">${ico(icon)}<span>${label}</span>${extra}</a>`;
  const streak = streakDays();
  $('#nav').innerHTML = `
    <div class="nav-sec">Practice</div>
    ${item('home', 'home', 'Dashboard')}
    ${item('library', 'book', 'Exam library')}
    ${item('review', 'repeat', 'Smart review', due ? `<span class="badge">${due}</span>` : '')}
    ${item('flash', 'cards', 'Flashcards')}
    <div class="nav-sec">Insights</div>
    ${item('stats', 'chart', 'Statistics')}
    ${item('settings', 'settings', 'Settings')}
    <div class="nav-foot"><span class="muted">Current streak</span><b>${streak ? '🔥 ' + streak : '–'} ${streak === 1 ? 'day' : streak ? 'days' : ''}</b>
      <span class="muted">${todayAct().q}/${S.state.settings.goal} questions today</span>
      <div class="mini-bar" style="margin-top:8px"><div style="width:${Math.min(100, todayAct().q / S.state.settings.goal * 100)}%"></div></div></div>`;
  $('#nav').querySelectorAll('[data-nav]').forEach(a => a.onclick = () => navigate(a.dataset.nav));
}
function navigate(k) {
  ({ home: renderHome, library: renderLibrary, review: renderReview, flash: () => renderFlash(), stats: renderStats, settings: renderSettings })[k]();
}
$('#btnNav').onclick = () => { S.state.settings.navMin = !S.state.settings.navMin; applySettings(); persist(); };
$('#btnPalette').onclick = () => openPalette();

/* ======================================================= ACTIVITY / SRS */
const IV_DAYS = [0, 1, 3, 7, 16, 35];
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function todayAct() { return S.state.activity[dayKey()] || { q: 0, ok: 0, secs: 0 }; }
function actFor(k) { return S.state.activity[k] = S.state.activity[k] || { q: 0, ok: 0, secs: 0 }; }
function backfillActivity() {
  if (S.state.flags.backfilled) return;
  for (const h of S.state.history) { const a = actFor(dayKey(new Date(h.date))); a.q += h.graded || 0; a.ok += h.correct || 0; a.secs += h.duration || 0; }
  S.state.flags.backfilled = true;
}
function logActivity(ok) {
  const a = actFor(dayKey());
  a.q++; if (ok) a.ok++;
  const hr = new Date().getHours();
  if (hr >= 23) S.state.flags.night = true;
  if (hr < 7) S.state.flags.early = true;
  if (a.q === S.state.settings.goal) {
    S.state.flags.goal = true;
    setTimeout(() => { toast(`🎯 Daily goal reached — ${a.q} questions today!`, 3500); celebrate(); }, 450);
  }
  setTimeout(checkBadges, 0);
}
function logTime(sec) { actFor(dayKey()).secs += sec; }
function streakDays() {
  let d = new Date(), n = 0;
  if (!(S.state.activity[dayKey(d)]?.q)) d.setDate(d.getDate() - 1); // today not started yet: count up to yesterday
  while (S.state.activity[dayKey(d)]?.q) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function srsBox(st) { return st.box ?? ((st.lastOk || 0) > (st.lastWrong || 0) ? Math.max(0, Math.min(3, st.ok - st.wrong)) : 0); }
function srsUpdate(st, ok) {
  const box = ok ? Math.min(5, (st.box ?? 0) + 1) : 0;
  st.box = box;
  st.due = Date.now() + (ok ? IV_DAYS[box] * 864e5 : 10 * 60e3);
}
function srsDue(st) {
  if (st.due != null) return st.due;
  if ((st.lastWrong || 0) > (st.lastOk || 0)) return 0;
  return (st.lastOk || 0) + IV_DAYS[Math.max(1, srsBox(st))] * 864e5;
}
function qLevel(st) {
  if (!st || !st.seen) return 'new';
  if ((st.lastWrong || 0) > (st.lastOk || 0)) return 'weak';
  return srsBox(st) >= 3 ? 'mastered' : 'learning';
}
function dueList(e, at = Date.now()) {
  const st = S.state.stats[e.id] || {};
  return e.numbers.filter(n => st[n]?.seen && srsDue(st[n]) <= at);
}
function mastery(e) {
  const st = S.state.stats[e.id] || {};
  const m = { new: 0, weak: 0, learning: 0, mastered: 0, total: e.numbers.length };
  for (const n of e.numbers) m[qLevel(st[n])]++;
  m.due = dueList(e).length;
  m.ready = m.total ? Math.round(100 * (m.mastered + .6 * m.learning + .15 * m.weak) / m.total) : 0;
  return m;
}
function masteryBar(m) {
  const p = k => (m[k] / (m.total || 1) * 100).toFixed(2) + '%';
  return `<div><div class="stack-bar"><div style="width:${p('mastered')};background:var(--good)" title="Mastered ${m.mastered}"></div><div style="width:${p('learning')};background:var(--accent)" title="Learning ${m.learning}"></div><div style="width:${p('weak')};background:var(--bad)" title="Need work ${m.weak}"></div></div>
    <div class="legend-row"><span><i style="background:var(--good)"></i>Mastered ${m.mastered}</span><span><i style="background:var(--accent)"></i>Learning ${m.learning}</span><span><i style="background:var(--bad)"></i>Need work ${m.weak}</span><span><i style="background:var(--line2)"></i>New ${m.new}</span></div></div>`;
}
function totals() {
  let seen = 0, ok = 0, wrong = 0, mastered = 0;
  for (const e of S.exams) {
    const st = S.state.stats[e.id] || {};
    for (const n of e.numbers) { const x = st[n]; if (!x) continue; seen += x.seen; ok += x.ok; wrong += x.wrong; if (qLevel(x) === 'mastered') mastered++; }
  }
  const secs = Object.values(S.state.activity).reduce((a, x) => a + (x.secs || 0), 0);
  return { seen, ok, wrong, mastered, acc: ok + wrong ? Math.round(ok / (ok + wrong) * 100) : null, secs };
}
const fmtDur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}m`; };

/* ======================================================= SESSION PRESETS */
const baseCfg = () => ({ randQ: true, randA: true, training: true, explain: true, timer: false, minutes: 999, pass: 75, candidate: S.state.settings.candidate || '' });
function quickQuiz(examId) { remember(examId); return startSession(examId, Object.assign(baseCfg(), { mode: 'random', count: 10 })); }
function remember(examId) { S.state.settings.homeExam = examId; }
async function startPreset(examId, p) {
  remember(examId);
  const e = S.exams.find(x => x.id === examId);
  if (p === 'quick') return quickQuiz(examId);
  if (p === 'sim') return startSession(examId, Object.assign(baseCfg(), { mode: 'random', count: Math.min(60, e.count), training: false, explain: false, timer: true, minutes: 90 }));
  if (p === 'weak') {
    const st = S.state.stats[examId] || {};
    if (!e.numbers.some(n => st[n]?.wrong)) { toast('No missed questions yet — nice!'); return; }
    return startSession(examId, Object.assign(baseCfg(), { mode: 'wrong', wrongMin: 1 }));
  }
  if (p === 'due') {
    const st = S.state.stats[examId] || {};
    let ids = dueList(e).slice(0, 40);
    if (ids.length < 15) ids = ids.concat(shuffle(e.numbers.filter(n => !st[n]?.seen)).slice(0, 15 - ids.length)); // top up with new questions
    if (!ids.length) { toast('Nothing due right now — everything is reviewed 🎉'); return; }
    return startSession(examId, Object.assign(baseCfg(), { mode: 'ids', ids, smart: true }));
  }
}
function homeExam() {
  const id = S.state.settings.homeExam;
  if (S.exams.some(e => e.id === id)) return S.exams.find(e => e.id === id);
  const last = S.state.history[S.state.history.length - 1];
  return S.exams.find(e => e.id === last?.examId) || S.exams[0];
}

/* ============================================================ CHARTS */
function ringSvg(pct, size = 120, sw = 10, color = 'var(--accent)', center = '') {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct || 0));
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" style="transform:rotate(-90deg)">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line2)" stroke-width="${sw}" fill="none" opacity=".6"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${sw}" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v / 100)}" style="transition:stroke-dashoffset .8s ease"/></svg>
    <div class="ring-c">${center}</div></div>`;
}
function donut(parts, size = 150, sw = 18, center = '') {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, r = (size - sw) / 2, c = 2 * Math.PI * r;
  let off = 0;
  const segs = parts.filter(p => p.v).map(p => { const len = p.v / tot * c; const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${p.c}" stroke-width="${sw}" fill="none" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}"><title>${p.l}: ${p.v}</title></circle>`; off += len; return s; }).join('');
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" style="transform:rotate(-90deg)"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line)" stroke-width="${sw}" fill="none"/>${segs}</svg><div class="ring-c">${center}</div></div>`;
}
function lineChart(vals, { h = 170, max = 100, pass = null, tips = [], w = 640 } = {}) {
  const n = vals.length;
  if (!n) return '<div class="empty-w">Finish an exam or practice session and your score trend shows up here.</div>';
  const l = 34, r = 12, t = 10, b = 22, gid = 'g' + uid();
  const x = i => n === 1 ? (l + w - r) / 2 : l + i * (w - l - r) / (n - 1);
  const y = v => t + (h - t - b) * (1 - v / max);
  const pts = vals.map((v, i) => [x(i), y(v)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = `${d} L${pts[n - 1][0]} ${y(0)} L${pts[0][0]} ${y(0)} Z`;
  const grid = [0, 25, 50, 75, 100].map(v => `<line class="grid-l" x1="${l}" x2="${w - r}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
  const passL = pass != null ? `<line x1="${l}" x2="${w - r}" y1="${y(pass)}" y2="${y(pass)}" stroke="var(--warn)" stroke-dasharray="5 5" stroke-width="1.5"/><text x="${w - r}" y="${y(pass) - 5}" text-anchor="end" style="fill:var(--warn)">pass ${pass}%</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${passL}<path d="${area}" fill="url(#${gid})"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--panel-solid)" stroke="var(--accent)" stroke-width="2"><title>${esc(tips[i] || vals[i] + '%')}</title></circle>`).join('')}</svg>`;
}
function scoreChart(hist, h = 170, w = 640) {
  const last = hist.slice(-25);
  return lineChart(last.map(x => x.pct), { h, w, pass: last.length ? last[last.length - 1].pass : null, tips: last.map(x => `${x.pct}% · ${x.title} · ${fmtDate(x.date)}${x.training ? ' · training' : ''}`) });
}
function barChart(days) {
  const w = 640, h = 170, l = 30, b = 22, t = 8, n = days.length;
  const max = Math.max(5, ...days.map(d => d.q));
  const bw = (w - l - 10) / n;
  const y = v => t + (h - t - b) * (1 - v / max);
  const bars = days.map((d, i) => {
    const x0 = l + i * bw + bw * .18, ww = bw * .64;
    const okH = (h - t - b) * d.ok / max, wrH = (h - t - b) * (d.q - d.ok) / max;
    return `<g><title>${d.label}: ${d.q} answered, ${d.ok} correct</title>
      <rect x="${x0}" y="${y(0) - okH}" width="${ww}" height="${okH}" rx="3" fill="var(--good)" opacity=".85"/>
      <rect x="${x0}" y="${y(0) - okH - wrH}" width="${ww}" height="${wrH}" rx="3" fill="var(--bad)" opacity=".75"/>
      <text x="${x0 + ww / 2}" y="${h - 6}" text-anchor="middle">${d.short}</text></g>`;
  }).join('');
  const grid = [0, .5, 1].map(f => Math.round(max * f)).map(v => `<line class="grid-l" x1="${l}" x2="${w - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 5}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}">${grid}${bars}</svg>`;
}
function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const a = S.state.activity[dayKey(d)] || { q: 0, ok: 0, secs: 0 };
    out.push({ q: a.q, ok: a.ok, secs: a.secs, label: d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }), short: i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'narrow' }) + d.getDate() });
  }
  return out;
}
function heatmap(weeks = 22) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - (weeks - 1) * 7 - start.getDay());
  let cells = '';
  for (let d = new Date(start); d <= today || d.getDay() !== 0; d.setDate(d.getDate() + 1)) {
    const k = dayKey(d), q = S.state.activity[k]?.q || 0, future = d > today;
    const lv = q >= 50 ? 4 : q >= 25 ? 3 : q >= 10 ? 2 : q > 0 ? 1 : 0;
    cells += `<i class="${lv ? 'l' + lv : ''}${k === dayKey(today) ? ' today' : ''}" style="${future ? 'visibility:hidden' : ''}" title="${d.toLocaleDateString([], { dateStyle: 'medium' })}: ${q} question${q === 1 ? '' : 's'}"></i>`;
  }
  return `<div class="heat-box"><div class="heat">${cells}</div></div>
    <div class="row small muted" style="margin-top:8px;gap:6px">Less <span class="heat-legend"><i></i><i class="l1 hl"></i><i class="l2 hl"></i><i class="l3 hl"></i><i class="l4 hl"></i></span> More</div>`;
}

/* ============================================================ BADGES */
function badgeList() {
  const t = totals(), streak = Math.max(streakDays(), S.state.flags.bestStreak || 0), f = S.state.flags;
  return [
    ['first', '🌱', 'First steps', 'Answer your first question', t.seen >= 1],
    ['q100', '💯', 'Century', 'Answer 100 questions', t.seen >= 100],
    ['q500', '🚀', 'Power user', 'Answer 500 questions', t.seen >= 500],
    ['q1000', '🏔️', 'Marathon', 'Answer 1,000 questions', t.seen >= 1000],
    ['streak3', '🔥', 'On fire', 'Study 3 days in a row', streak >= 3],
    ['streak7', '⚡', 'Unstoppable', '7-day streak', streak >= 7],
    ['streak30', '👑', 'Legend', '30-day streak', streak >= 30],
    ['goal', '🎯', 'Goal getter', 'Hit your daily goal', !!f.goal],
    ['master50', '🧠', 'Big brain', 'Master 50 questions', t.mastered >= 50],
    ['master200', '🦾', 'Walking manual', 'Master 200 questions', t.mastered >= 200],
    ['pass', '🎓', 'Exam ready', 'Pass a session in exam mode', !!f.pass],
    ['perfect', '💎', 'Flawless', '100% on 10+ questions', !!f.perfect],
    ['review', '🔁', 'Smart learner', 'Finish a smart review', !!f.review],
    ['flash', '🃏', 'Card shark', 'Review 50 flashcards', (f.flashN || 0) >= 50],
    ['night', '🦉', 'Night owl', 'Study after 11 pm', !!f.night],
    ['early', '🐦', 'Early bird', 'Study before 7 am', !!f.early],
  ].map(([id, icon, name, desc, got]) => ({ id, icon, name, desc, got }));
}
function checkBadges() {
  S.state.flags.bestStreak = Math.max(S.state.flags.bestStreak || 0, streakDays());
  const got = badgeList().filter(b => b.got);
  if (!S.state.flags.badges) { S.state.flags.badges = got.map(b => b.id); return; }
  const fresh = got.filter(b => !S.state.flags.badges.includes(b.id));
  if (!fresh.length) return;
  S.state.flags.badges.push(...fresh.map(b => b.id));
  persist();
  setTimeout(() => { toast(`🏆 Achievement unlocked: ${fresh[0].icon} ${fresh[0].name}`, 3800); celebrate(); }, 900);
}
const badgesHtml = list => `<div class="badges">${list.map(b => `<div class="badge-c ${b.got ? 'got' : ''}" title="${esc(b.desc)}"><div class="b-ico">${b.icon}</div><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`).join('')}</div>`;

/* ============================================================ DASHBOARD */
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Burning the midnight oil' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
function renderHome() {
  enterPage('home'); setTopInfo('');
  checkBadges();
  const st = S.state.settings, t = totals(), streak = streakDays(), today = todayAct();
  const goalPct = Math.min(100, Math.round(today.q / st.goal * 100));
  const ex = homeExam();
  const due = S.exams.reduce((a, e) => a + dueList(e).length, 0);
  const sessions = S.state.sessions.filter(s => S.exams.some(e => e.id === s.examId)).sort((a, b) => b.updated - a.updated);
  const weak = [];
  for (const e of S.exams) { const s2 = S.state.stats[e.id] || {}; for (const n of e.numbers) { const x = s2[n]; if (x && x.wrong && qLevel(x) === 'weak') weak.push({ e, n, x }); } }
  weak.sort((a, b) => (b.x.wrong - b.x.ok) - (a.x.wrong - a.x.ok) || (b.x.lastWrong || 0) - (a.x.lastWrong || 0));
  const name = st.candidate ? ', ' + esc(st.candidate.split(' ')[0]) : '';
  const tile = (tint, icon, val, lbl) => `<div class="w span-3 tile"><div class="t-ico ${tint}">${icon}</div><div><div class="t-val">${val}</div><div class="t-lbl">${lbl}</div></div></div>`;
  const qa = (k, tint, icon, title, sub) => `<button class="qa" data-qa="${k}"><div class="t-ico ${tint}">${ico(icon)}</div><b>${title}</b><span>${sub}</span></button>`;

  $('#view').innerHTML = `<div class="page"><div class="page-in fade-in"><div class="w-grid">
    <div class="w hero span-12">
      <div style="flex:1;min-width:260px">
        <div class="muted small">${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <h2>${greeting()}${name} 👋</h2>
        <div class="sub">${!S.exams.length ? 'Add your first exam to get started.' : due ? `You have <b>${due}</b> question${due === 1 ? '' : 's'} due for review. Keep the streak going!` : today.q >= st.goal ? 'Daily goal smashed — anything more is a bonus 💪' : `${st.goal - today.q} more question${st.goal - today.q === 1 ? '' : 's'} to reach today's goal.`}</div>
        ${examCountdownHtml()}
        <div class="row" style="margin-top:16px">
          ${S.exams.length ? `<button class="primary big" id="hReview">${ico('repeat')} Smart review${due ? ` (${due})` : ''}</button><button class="big" id="hQuick">${ico('zap')} Quick 10</button>` : ''}
          <button class="big" id="hAdd">${ico('plus')} Add exam</button>
        </div>
      </div>
      ${ringSvg(goalPct, 132, 12, goalPct >= 100 ? 'var(--good)' : 'var(--accent)', `<b>${today.q}/${st.goal}</b><span>daily goal</span>`)}
    </div>
    ${tile('tint-orange', ico('flame'), streak, `day streak${S.state.flags.bestStreak > streak ? ` · best ${S.state.flags.bestStreak}` : ''}`)}
    ${tile('tint-green', ico('target'), t.acc != null ? t.acc + '%' : '–', 'overall accuracy')}
    ${tile('tint-blue', ico('check'), t.seen.toLocaleString(), `answers · ${t.mastered} mastered`)}
    ${tile('tint-violet', ico('clock'), fmtDur(t.secs), `study time · ${fmtDur(today.secs)} today`)}

    <div class="w span-6"><h3>${ico('zap')} Quick actions <span class="spacer"></span>
      ${S.exams.length ? `<select id="hExam" style="text-transform:none;letter-spacing:0;font-weight:500">${S.exams.map(e => `<option value="${esc(e.id)}" ${e.id === ex?.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select>` : ''}</h3>
      ${S.exams.length ? `<div class="qa-grid">
        ${qa('quick', 'tint-orange', 'zap', 'Quick 10', '10 random questions, instant feedback')}
        ${qa('due', 'tint-blue', 'repeat', 'Smart review', `${ex ? dueList(ex).length : 0} due · spaced repetition`)}
        ${qa('sim', 'tint-violet', 'clock', 'Exam simulation', `${Math.min(60, ex?.count || 0)} questions · 90 min · timed`)}
        ${qa('flash', 'tint-cyan', 'cards', 'Flashcards', 'Flip, recall, rate yourself')}
        ${qa('weak', 'tint-rose', 'target', 'Weak spots', 'Questions you have missed')}
        ${qa('custom', 'tint-green', 'settings', 'Custom exam…', 'Pick range, timer and options')}
      </div>` : '<div class="empty-w">Add an exam to unlock quick actions.</div>'}
    </div>
    <div class="w span-6"><h3>${ico('flame')} Activity <span class="spacer"></span><span class="muted small">${(n => `${n} active day${n === 1 ? '' : 's'}`)(Object.values(S.state.activity).filter(a => a.q).length)}</span></h3>${heatmap()}</div>

    ${sessions.length ? `<div class="w span-12"><h3>${ico('play')} Continue where you left off</h3><div class="list-clean">${sessions.slice(0, 3).map((s, i) => {
      const ans = Object.keys(s.ans).length, pct = Math.round(ans / s.order.length * 100);
      return `<div class="li" data-sess="${i}"><div class="t-ico tint-blue" style="width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center">${ico('play')}</div>
        <div class="li-main"><div><b>${esc(s.title)}</b> <span class="muted small">· ${s.cfg.training ? 'Training' : 'Exam'} · ${fmtDate(s.updated)}</span></div>
        <div class="mini-bar" style="margin-top:6px;max-width:420px"><div style="width:${pct}%"></div></div></div>
        <span class="muted small">${ans}/${s.order.length}</span><button class="primary">Resume</button></div>`;
    }).join('')}</div></div>` : ''}

    <div class="w span-7"><h3>${ico('chart')} Score trend</h3>${scoreChart(S.state.history)}</div>
    <div class="w span-5"><h3>${ico('trophy')} Exam readiness</h3>
      ${S.exams.length ? `<div class="list-clean">${S.exams.map(e => { const m = mastery(e); return `<div class="li" data-ex="${esc(e.id)}">${ringSvg(m.ready, 54, 6, m.ready >= 75 ? 'var(--good)' : m.ready >= 40 ? 'var(--accent)' : 'var(--warn)', `<b style="font-size:.85em">${m.ready}%</b>`)}
        <div class="li-main"><div><b>${esc(e.title)}</b></div><div class="muted small">${m.mastered}/${m.total} mastered · ${m.due} due · ${m.new} new</div>
        <div class="stack-bar" style="margin-top:6px;height:6px"><div style="width:${m.mastered / m.total * 100}%;background:var(--good)"></div><div style="width:${m.learning / m.total * 100}%;background:var(--accent)"></div><div style="width:${m.weak / m.total * 100}%;background:var(--bad)"></div></div></div></div>`; }).join('')}</div>` : '<div class="empty-w">No exams yet.</div>'}
    </div>

    <div class="w span-6"><h3>${ico('target')} Weak spots <span class="spacer"></span>${weak.length ? `<span class="muted small">${weak.length} to fix</span>` : ''}</h3>
      ${weak.length ? `<div class="list-clean">${weak.slice(0, 6).map((w, i) => `<div class="li" data-weak="${i}"><span class="pill bad">${w.x.wrong}✖</span><div class="li-main"><div class="small" data-qt="${esc(w.e.id)}|${w.n}">Question ${w.n}</div><div class="muted small">${esc(w.e.title)} · #${w.n} · ${w.x.ok}✔</div></div>${ico('arrowR')}</div>`).join('')}</div>` : '<div class="empty-w">No weak spots right now. 🎉<br>Questions you miss will show up here.</div>'}
    </div>
    <div class="w span-6"><h3>${ico('star')} Achievements <span class="spacer"></span><span class="muted small">${badgeList().filter(b => b.got).length}/${badgeList().length} unlocked</span></h3>
      ${badgesHtml(badgeList().sort((a, b) => b.got - a.got).slice(0, 8))}
      <div class="row" style="margin-top:10px"><span class="spacer"></span><button class="ghost" id="hAllBadges">See all ${ico('arrowR')}</button></div>
    </div>
  </div></div></div>`;

  const v = $('#view');
  $('#hAdd').onclick = importExam;
  if ($('#hReview')) $('#hReview').onclick = renderReview;
  if ($('#hQuick')) $('#hQuick').onclick = () => quickQuiz(homeExam().id);
  if ($('#hExam')) $('#hExam').onchange = e => { remember(e.target.value); persist(); renderHome(); };
  $('#hAllBadges').onclick = renderStats;
  v.querySelectorAll('[data-qa]').forEach(b => b.onclick = () => {
    const id = homeExam().id, k = b.dataset.qa;
    if (k === 'flash') renderFlash(id); else if (k === 'custom') openStartDialog(id); else startPreset(id, k);
  });
  v.querySelectorAll('[data-sess]').forEach(li => li.onclick = () => resumeSession(sessions[+li.dataset.sess]));
  v.querySelectorAll('[data-ex]').forEach(li => li.onclick = () => { remember(li.dataset.ex); openStartDialog(li.dataset.ex); });
  v.querySelectorAll('[data-weak]').forEach(li => li.onclick = () => { const w = weak[+li.dataset.weak]; startSession(w.e.id, Object.assign(baseCfg(), { mode: 'ids', ids: weak.filter(x => x.e.id === w.e.id).map(x => x.n) })); });
  // fill in question text for the weak list (exam files load lazily)
  const need = [...new Set(weak.slice(0, 6).map(w => w.e.id))];
  need.forEach(id => loadExam(id).then(exm => v.querySelectorAll(`[data-qt^="${CSS.escape(id)}|"]`).forEach(el => {
    const q = exm._map[el.dataset.qt.split('|').pop()]; if (q) el.textContent = (q.stem.find(x => x.t === 'text')?.v || '(exhibit question)').slice(0, 110);
  })).catch(() => {}));
}

/* ============================================================ SMART REVIEW */
function renderReview() {
  enterPage('review'); setTopInfo('');
  const now = Date.now();
  const cards = S.exams.map(e => {
    const st = S.state.stats[e.id] || {}, m = mastery(e);
    const boxes = [0, 0, 0, 0, 0, 0];
    for (const n of e.numbers) if (st[n]?.seen) boxes[Math.min(5, qLevel(st[n]) === 'weak' ? 0 : srsBox(st[n]))]++;
    const soon = dueList(e, now + 864e5).length - m.due, week = dueList(e, now + 7 * 864e5).length - m.due;
    const mx = Math.max(1, ...boxes);
    return `<div class="w span-6"><h3>${ico('brain')} ${esc(e.title)}</h3>
      <div class="row" style="gap:22px;align-items:center">
        ${ringSvg(m.total ? Math.round((m.total - m.new) / m.total * 100) : 0, 110, 10, 'var(--accent)', `<b>${m.due}</b><span>due now</span>`)}
        <div style="flex:1;min-width:220px">
          <div class="small muted" style="margin-bottom:6px">Memory boxes (left = shaky, right = solid)</div>
          <div style="display:flex;gap:6px;align-items:flex-end;height:80px">${boxes.map((b, i) => `<div style="flex:1;text-align:center"><div title="Box ${i}: ${b}" style="height:${Math.max(3, b / mx * 64)}px;border-radius:6px 6px 2px 2px;background:${i === 0 ? 'var(--bad)' : i >= 3 ? 'var(--good)' : 'var(--accent)'};opacity:${.45 + i * .1}"></div><div class="small muted">${b}</div></div>`).join('')}</div>
          <div class="small muted" style="margin-top:6px">${soon} more due tomorrow · ${week} within 7 days · ${m.new} never seen</div>
        </div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="primary" data-rv="${esc(e.id)}">${ico('repeat')} Review now${m.due ? ` (${Math.min(40, m.due)})` : ''}</button>
        <button data-rf="${esc(e.id)}">${ico('cards')} As flashcards</button>
        <button class="ghost" data-rn="${esc(e.id)}">${ico('plus')} Learn 15 new</button>
      </div></div>`;
  }).join('');
  $('#view').innerHTML = `<div class="page"><div class="page-in fade-in">
    <div class="page-head"><div><h1>Smart review</h1><div class="sub">Spaced repetition: questions you get right come back after 1, 3, 7, 16 and 35 days. Missed questions come back in 10 minutes.</div></div></div>
    <div class="w-grid">${cards || '<div class="w span-12 empty"><div class="em-ico">🧠</div><div class="big">No exams yet</div>Add an exam first.</div>'}</div></div></div>`;
  const v = $('#view');
  v.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => startPreset(b.dataset.rv, 'due'));
  v.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => renderFlash(b.dataset.rf, 'due'));
  v.querySelectorAll('[data-rn]').forEach(b => b.onclick = () => {
    const e = S.exams.find(x => x.id === b.dataset.rn), st = S.state.stats[e.id] || {};
    const ids = shuffle(e.numbers.filter(n => !st[n]?.seen)).slice(0, 15);
    if (!ids.length) return toast('You have seen every question in this exam 👏');
    startSession(e.id, Object.assign(baseCfg(), { mode: 'ids', ids }));
  });
}

/* ============================================================ FLASHCARDS */
async function renderFlash(examId, filter) {
  const e = examId ? S.exams.find(x => x.id === examId) : homeExam();
  enterPage('flash');
  if (!e) { $('#view').innerHTML = `<div class="page"><div class="empty"><div class="em-ico">🃏</div><div class="big">No exams yet</div>Add an exam to use flashcards.</div></div>`; return; }
  remember(e.id);
  filter = filter || (dueList(e).length ? 'due' : 'all');
  const ex = await loadExam(e.id);
  const st = S.state.stats[e.id] || {};
  const pick = {
    due: () => dueList(e), all: () => e.numbers.slice(), weak: () => e.numbers.filter(n => qLevel(st[n]) === 'weak'),
    new: () => e.numbers.filter(n => !st[n]?.seen), marked: () => e.numbers.filter(n => isMarked(e.id, n)),
  };
  S.flash = { e, ex, filter, deck: shuffle(pick[filter]()), i: 0, flip: false, ok: 0, bad: 0, t0: Date.now() };
  drawFlash();
}
function flashFaces(q) {
  const opts = q.options.map(o => ({ o, right: q.answer.includes(o.k) }));
  const front = `${segsHtml(q.stem)}${opts.map(({ o }) => `<div class="flash-opt"><b>${o.k}.</b> ${esc(o.v)}${(o.imgs || []).map(s => `<img src="${s}">`).join('')}</div>`).join('')}
    ${q.interactive ? `<div class="flash-opt muted">${q.interactive.kind === 'fill' ? 'Fill in the blank' : q.interactive.kind === 'dragdrop' ? 'Drag and drop: ' + q.interactive.slots.length + ' boxes to match' : 'Hotspot: ' + q.interactive.rows.length + ' rows'}</div>` : ''}`;
  const qt = q.stem.filter(x => x.t === 'text').map(x => x.v).join(' ');
  let back = qt ? `<div class="muted small" style="margin:0 70px 12px 0">${esc(qt.length > 220 ? qt.slice(0, 220) + '…' : qt)}</div>` : '';
  if (q.interactive) back += (q.interactive.slots || q.interactive.rows).map(x => `<div class="flash-opt right">${x.label && x.label !== 'Answer' ? esc(x.label) + ' → ' : ''}${esc(String(x.answer).split('|')[0])}</div>`).join('');
  else if (opts.length) back += opts.map(({ o, right }) => `<div class="flash-opt ${right ? 'right' : ''}"><b>${o.k}.</b> ${esc(o.v)}</div>`).join('');
  if (q.answerParts?.length) back += segsHtml(q.answerParts);
  if (q.explanation?.length) back += `<div class="explain"><h4>Explanation</h4>${segsHtml(q.explanation)}</div>`;
  if (!q.interactive && !opts.length && !q.answerParts?.length) back += '<div class="muted">No answer in the source for this question.</div>';
  return { front, back };
}
function drawFlash(midFlip) {
  const F = S.flash, e = F.e;
  const segBtn = (k, l) => `<button data-ff="${k}" class="${F.filter === k ? 'on' : ''}">${l}</button>`;
  const head = `<div class="page-head"><div><h1>Flashcards</h1><div class="sub">Read the question, recall the answer, flip the card and rate yourself. Results feed into Smart review.</div></div><span class="spacer"></span>
    <select id="fExam">${S.exams.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>
    <div class="seg">${segBtn('due', `Due (${dueList(e).length})`)}${segBtn('weak', 'Weak')}${segBtn('new', 'New')}${segBtn('marked', 'Marked')}${segBtn('all', 'All')}</div></div>`;
  let body;
  if (!F.deck.length) body = `<div class="w flash-done"><div class="em-ico">🎉</div><h2>Nothing in this deck</h2><div class="muted">Try another filter — or come back later when more cards are due.</div></div>`;
  else if (F.i >= F.deck.length) {
    const pct = Math.round(F.ok / Math.max(1, F.ok + F.bad) * 100);
    body = `<div class="w flash-done fade-in"><div class="em-ico">${pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '💪'}</div><h2>Deck complete!</h2>
      <div class="muted">${F.ok} known · ${F.bad} to review again · ${pct}% recall · ${fmtDur((Date.now() - F.t0) / 1000)}</div>
      <div class="row" style="justify-content:center;margin-top:18px"><button class="primary" id="fAgain">${ico('repeat')} Go again</button><button id="fHome">${ico('home')} Dashboard</button></div></div>`;
    if (!F.celebrated && pct >= 80 && F.ok + F.bad >= 5) { F.celebrated = true; setTimeout(celebrate, 200); }
  } else {
    const q = F.ex._map[F.deck[F.i]], f = flashFaces(q), sq = (S.state.stats[e.id] || {})[q.n];
    body = `<div class="row"><span class="muted small">Card ${F.i + 1} of ${F.deck.length} · #${q.n}</span><span class="spacer"></span><span class="pill good">✔ ${F.ok}</span><span class="pill bad">✖ ${F.bad}</span></div>
      <div class="mini-bar" style="margin-top:8px"><div style="width:${F.i / F.deck.length * 100}%"></div></div>
      <div class="flash-stage"><div class="flash-card ${F.flip ? 'flip' : ''}" id="fCard">
        <div class="flash-face front"><span class="f-tag pill info">${sq ? qLevel(sq) : 'new'}</span>${f.front}</div>
        <div class="flash-face back"><span class="f-tag pill good">answer</span>${f.back}</div></div></div>
      <div class="flash-btns">${F.flip
        ? `<button class="big btn-again" id="fBad">✖ Didn't know <kbd>1</kbd></button><button class="big btn-good" id="fOk">✔ Knew it <kbd>2</kbd></button>`
        : `<button class="big primary" id="fFlip">Show answer <kbd>Space</kbd></button>`}</div>`;
  }
  $('#view').innerHTML = `<div class="page"><div class="page-in flash-wrap">${head}${body}</div></div>`;
  $('#fExam').onchange = ev => renderFlash(ev.target.value);
  $('#view').querySelectorAll('[data-ff]').forEach(b => b.onclick = () => renderFlash(e.id, b.dataset.ff));
  const card = $('#fCard');
  if (card && midFlip) { card.classList.add('anim'); card.style.animationDelay = '-.17s'; }
  if (card) card.onclick = ev => { if (ev.target.tagName !== 'IMG') flashFlip(); };
  if ($('#fFlip')) $('#fFlip').onclick = flashFlip;
  if ($('#fOk')) $('#fOk').onclick = () => flashRate(true);
  if ($('#fBad')) $('#fBad').onclick = () => flashRate(false);
  if ($('#fAgain')) $('#fAgain').onclick = () => renderFlash(e.id, F.filter);
  if ($('#fHome')) $('#fHome').onclick = renderHome;
}
function flashFlip() {
  const c = $('#fCard'); if (!c || S.flash.busy) return;
  S.flash.busy = true;
  c.classList.add('anim');
  setTimeout(() => { S.flash.flip = !S.flash.flip; S.flash.busy = false; drawFlash(true); }, 170); // swap faces at the thin point of the flip
}
function flashRate(ok) {
  const F = S.flash; if (F.i >= F.deck.length || !F.flip) return;
  const n = F.deck[F.i];
  recordResult(F.e.id, n, ok); sfx(ok);
  logTime(Math.min(90, (Date.now() - (F.tc || F.t0)) / 1000)); F.tc = Date.now();
  S.state.flags.flashN = (S.state.flags.flashN || 0) + 1;
  if (ok) F.ok++; else { F.bad++; if (F.deck.length - F.i > 3) F.deck.push(n); } // missed cards come back later in the deck
  F.i++; F.flip = false; persist(); renderNav('flash'); drawFlash();
}
function flashKey(e) {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const F = S.flash; if (!F || F.i >= F.deck.length) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!F.flip) flashFlip(); else flashRate(true); }
  else if (e.key === '1' && F.flip) flashRate(false);
  else if (e.key === '2' && F.flip) flashRate(true);
  else if (e.key === 'ArrowRight') { F.i++; F.flip = false; drawFlash(); }
  else if (e.key === 'ArrowLeft' && F.i > 0) { F.i--; F.flip = false; drawFlash(); }
}

/* ============================================================ STATISTICS */
function renderStats() {
  enterPage('stats'); setTopInfo('');
  const t = totals(), h = S.state.history, days = lastDays(14);
  const passRate = h.length ? Math.round(h.filter(x => x.passed).length / h.length * 100) : null;
  const tile = (tint, icon, val, lbl) => `<div class="w span-3 tile"><div class="t-ico ${tint}">${ico(icon)}</div><div><div class="t-val">${val}</div><div class="t-lbl">${lbl}</div></div></div>`;
  const week = days.slice(-7).reduce((a, d) => a + d.q, 0), weekSecs = days.slice(-7).reduce((a, d) => a + d.secs, 0);
  $('#view').innerHTML = `<div class="page"><div class="page-in fade-in">
    <div class="page-head"><div><h1>Statistics</h1><div class="sub">Everything you have practised, across all exams.</div></div></div>
    <div class="w-grid">
      ${tile('tint-blue', 'check', t.seen.toLocaleString(), 'questions answered')}
      ${tile('tint-green', 'target', t.acc != null ? t.acc + '%' : '–', 'overall accuracy')}
      ${tile('tint-violet', 'trophy', h.length, `sessions finished${passRate != null ? ' · ' + passRate + '% passed' : ''}`)}
      ${tile('tint-orange', 'clock', fmtDur(t.secs), 'total study time')}
      <div class="w span-7"><h3>${ico('chart')} Last 14 days <span class="spacer"></span><span class="muted small">${week} answered this week · ${fmtDur(weekSecs)}</span></h3>${barChart(days)}
        <div class="legend-row"><span><i style="background:var(--good)"></i>Correct</span><span><i style="background:var(--bad)"></i>Wrong</span></div></div>
      <div class="w span-5"><h3>${ico('brain')} Mastery by exam</h3>
        ${S.exams.length ? S.exams.map(e => { const m = mastery(e); return `<div class="row" style="gap:16px;margin-bottom:12px;flex-wrap:nowrap">
          ${donut([{ v: m.mastered, c: 'var(--good)', l: 'Mastered' }, { v: m.learning, c: 'var(--accent)', l: 'Learning' }, { v: m.weak, c: 'var(--bad)', l: 'Need work' }], 96, 13, `<b style="font-size:1em">${m.ready}%</b><span>ready</span>`)}
          <div style="flex:1;min-width:0"><b>${esc(e.title)}</b>${masteryBar(m)}</div></div>`; }).join('') : '<div class="empty-w">No exams yet.</div>'}
      </div>
      <div class="w span-12"><h3>${ico('chart')} Score history</h3>${scoreChart(h, 220, 1200)}</div>
      <div class="w span-12"><h3>${ico('flame')} Study calendar</h3>${heatmap(40)}</div>
      <div class="w span-12"><h3>${ico('star')} Achievements <span class="spacer"></span><span class="muted small">${badgeList().filter(b => b.got).length} of ${badgeList().length}</span></h3>${badgesHtml(badgeList())}</div>
    </div></div></div>`;
}

/* ============================================================ SETTINGS */
function renderSettings() {
  enterPage('settings'); setTopInfo('');
  const st = S.state.settings;
  const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`;
  $('#view').innerHTML = `<div class="page"><div class="page-in fade-in" style="max-width:860px">
    <div class="page-head"><div><h1>Settings</h1><div class="sub">Make Dumps Player yours.</div></div></div>
    <div class="w" style="margin-bottom:16px"><h3>${ico('sun')} Appearance</h3>
      <div class="set-row"><div class="set-l"><b>Theme</b><span>Dark or light look.</span></div>
        <div class="seg"><button data-th="dark" class="${st.theme !== 'light' ? 'on' : ''}">${ico('moon')} Dark</button><button data-th="light" class="${st.theme === 'light' ? 'on' : ''}">${ico('sun')} Light</button></div></div>
      <div class="set-row"><div class="set-l"><b>Accent colour</b><span>Used for buttons, highlights and charts.</span></div>
        <div class="swatches">${Object.entries(ACCENTS).map(([k, v]) => `<button class="swatch ${st.accent === k ? 'on' : ''}" data-ac="${k}" title="${k}" style="background:${v[0]}"></button>`).join('')}</div></div>
      <div class="set-row"><div class="set-l"><b>Text size</b><span>${st.fs}px — also available in the top bar (A− / A+).</span></div>
        <input type="range" id="sFs" min="12" max="24" value="${st.fs}" style="width:200px"></div>
      <div class="set-row"><div class="set-l"><b>Compact menu</b><span>Show only icons in the left menu.</span></div>${sw('sNav', st.navMin)}</div>
    </div>
    <div class="w" style="margin-bottom:16px"><h3>${ico('target')} Practice</h3>
      ${S.cloud?.activated ? `<div class="set-row"><div class="set-l"><b>Your name</b><span>Comes from your license. Ask your admin to change it.</span></div><div class="row" style="gap:8px"><span class="pill info">${ico('key')} ${esc(st.candidate || S.cloud.label || '—')}</span></div></div>` : ''}
      <div class="set-row"><div class="set-l"><b>Daily goal</b><span>Questions per day. Drives the goal ring and streak.</span></div>
        <div class="seg">${[10, 20, 30, 50, 100].map(g => `<button data-goal="${g}" class="${st.goal === g ? 'on' : ''}">${g}</button>`).join('')}</div></div>
      <div class="set-row"><div class="set-l"><b>Exam date</b><span>Shows a countdown and how many questions per day you need to be ready.</span></div>
        <div class="row"><select id="sExamFor"><option value="">— exam —</option>${S.exams.map(e => `<option value="${esc(e.id)}" ${st.examFor === e.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select>
        <input type="date" id="sExamDate" value="${esc(st.examDate || '')}"></div></div>
      <div class="set-row"><div class="set-l"><b>Sound effects</b><span>Short sounds for right and wrong answers.</span></div>${sw('sSound', st.sound)}</div>
      <div class="set-row"><div class="set-l"><b>Celebrations</b><span>Confetti when you pass, hit your goal or unlock an achievement.</span></div>${sw('sConf', st.confetti)}</div>
    </div>
    <div class="w"><h3>${ico('folder')} Data</h3>
      <div class="set-row"><div class="set-l"><b>Exams folder</b><span>The converted .json exam files.</span></div><button id="sFolder">${ico('folder')} Open folder</button></div>
      <div class="set-row"><div class="set-l"><b>Move progress to another PC</b><span>Export your statistics, history, notes and streaks to a file, then import it on the other PC.</span></div>
        <div class="row"><button id="sExport">${ico('download')} Export</button><button id="sImport">${ico('folder')} Import…</button></div></div>
      <div class="set-row"><div class="set-l"><b>Automatic backups</b><span>A copy of your progress is saved every day (last 14 days are kept).</span></div><button id="sBackups">${ico('folder')} Open backups</button></div>
      <div class="set-row"><div class="set-l"><b>Reset all progress</b><span>Clears statistics, history, streaks, notes and achievements for every exam. Exams stay in the library.</span></div><button class="danger" id="sReset">Reset everything…</button></div>
      <div class="set-row"><div class="set-l"><b>Keyboard</b><span><kbd>Ctrl K</kbd> search · <kbd>A–J</kbd>/<kbd>1–9</kbd> answer · <kbd>Enter</kbd> next · <kbd>M</kbd> mark · <kbd>N</kbd> note · <kbd>Space</kbd> flip a flashcard</span></div></div>
    </div>
    <div class="w" style="margin-top:16px"><h3>${ico('download')} Updates</h3>
      <div class="set-row"><div class="set-l"><b>Dumps Player ${esc(UPD.info?.version || '')}</b><span>Updates download from GitHub and install automatically. During an exam you get a notice and the update installs when you finish.</span></div>
        <div class="row"><button id="sCheck">${ico('repeat')} Check for updates</button>${UPD.info?.repo ? `<button class="ghost" id="sRel">Release notes</button>` : ''}</div></div>
    </div></div></div>`;
  const v = $('#view'), save = () => { applySettings(); persist(); };
  v.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { st.theme = b.dataset.th; save(); renderSettings(); });
  v.querySelectorAll('[data-ac]').forEach(b => b.onclick = () => { st.accent = b.dataset.ac; save(); renderSettings(); });
  v.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { st.goal = +b.dataset.goal; save(); renderSettings(); });
  $('#sFs').oninput = ev => { st.fs = +ev.target.value; save(); };
  $('#sFs').onchange = renderSettings;
  $('#sNav').onchange = ev => { st.navMin = ev.target.checked; save(); };
  $('#sSound').onchange = ev => { st.sound = ev.target.checked; save(); if (st.sound) sfx(true); };
  $('#sConf').onchange = ev => { st.confetti = ev.target.checked; save(); if (st.confetti) celebrate(); };
  $('#sFolder').onclick = () => API.open_data_folder();
  $('#sExamFor').onchange = ev => { st.examFor = ev.target.value; save(); };
  $('#sExamDate').onchange = ev => { st.examDate = ev.target.value; save(); };
  $('#sCheck').onclick = () => checkForUpdate(true);
  if ($('#sRel')) $('#sRel').onclick = () => API.open_url(`https://github.com/${UPD.info.repo}/releases`);
  $('#sBackups').onclick = () => API.open_backups && API.open_backups();
  $('#sExport').onclick = async () => { if (await API.export_progress(S.state)) toast('Progress exported'); };
  $('#sImport').onclick = async () => {
    let st2; try { st2 = await API.import_progress(); } catch (err) { toast('Import failed: ' + (err.message || err)); return; }
    if (!st2) return;
    const ok = await ask('Import progress', 'Replace the progress on this PC with the imported file? (Today\'s automatic backup keeps a copy of the current progress.)', [{ label: 'Cancel', value: false }, { label: 'Replace', value: true, cls: 'primary' }]);
    if (!ok) return;
    S.state = Object.assign({ settings: {}, stats: {}, marks: {}, sessions: [], history: [], activity: {}, notes: {}, flags: {} }, st2);
    S.state.settings = Object.assign({ theme: 'dark', fs: 16, candidate: '', accent: 'blue', goal: 30, sound: true, confetti: true, navMin: false }, S.state.settings);
    applySettings(); persist(true); toast('Progress imported'); renderHome();
  };
  $('#sReset').onclick = async () => {
    if (await ask('Reset all progress', 'This clears <b>all</b> statistics, history, saved sessions, marks, notes, streaks and achievements. It cannot be undone.', [{ label: 'Cancel', value: false }, { label: 'Reset everything', value: true, cls: 'primary' }])) {
      Object.assign(S.state, { stats: {}, marks: {}, sessions: [], history: [], activity: {}, notes: {}, flags: { backfilled: true } });
      persist(true); toast('All progress cleared'); renderSettings();
    }
  };
}

/* ============================================================ NOTES */
function getNote(examId, n) { return (S.state.notes[examId] || {})[n] || ''; }
function editNote(examId, n, done) {
  const cur = getNote(examId, n);
  modal(`<h2>📝 Note for question #${n}</h2><textarea id="nTxt" placeholder="Write anything that helps you remember — mnemonics, why the answer is right, links…">${esc(cur)}</textarea>
    <div class="modal-actions">${cur ? '<button id="nDel" class="danger">Delete note</button><span class="spacer"></span>' : ''}<button id="nCancel">Cancel</button><button id="nSave" class="primary">Save note</button></div>`, m => {
    const ta = $('#nTxt', m); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    const set = val => { const all = S.state.notes[examId] = S.state.notes[examId] || {}; if (val) all[n] = val; else delete all[n]; persist(); closeModal(); if (done) done(); };
    $('#nSave', m).onclick = () => set(ta.value.trim());
    $('#nCancel', m).onclick = closeModal;
    if ($('#nDel', m)) $('#nDel', m).onclick = () => set('');
    ta.onkeydown = e => { if (e.key === 'Enter' && e.ctrlKey) set(ta.value.trim()); };
  });
}

/* ============================================================ COMMAND PALETTE */
function openPalette() {
  if (S.view === 'exam' && S.sess && !S.sess.review) { toast('Finish or pause the exam first (End exam → Save & quit)'); return; }
  const cmds = [
    { g: 'Go to', icon: 'home', label: 'Dashboard', run: renderHome },
    { g: 'Go to', icon: 'book', label: 'Exam library', run: renderLibrary },
    { g: 'Go to', icon: 'repeat', label: 'Smart review', run: renderReview },
    { g: 'Go to', icon: 'cards', label: 'Flashcards', run: () => renderFlash() },
    { g: 'Go to', icon: 'chart', label: 'Statistics', run: renderStats },
    { g: 'Go to', icon: 'settings', label: 'Settings', run: renderSettings },
    { g: 'Actions', icon: 'plus', label: 'Add exam…', run: importExam },
    { g: 'Actions', icon: 'sun', label: 'Toggle light / dark theme', run: () => { $('#btnTheme').click(); } },
  ];
  for (const e of S.exams) {
    cmds.push(
      { g: e.title, icon: 'zap', label: `Quick 10 — ${e.title}`, run: () => quickQuiz(e.id) },
      { g: e.title, icon: 'repeat', label: `Smart review — ${e.title}`, hint: `${dueList(e).length} due`, run: () => startPreset(e.id, 'due') },
      { g: e.title, icon: 'clock', label: `Exam simulation — ${e.title}`, run: () => startPreset(e.id, 'sim') },
      { g: e.title, icon: 'play', label: `Custom exam — ${e.title}`, run: () => openStartDialog(e.id) },
      { g: e.title, icon: 'cards', label: `Flashcards — ${e.title}`, run: () => renderFlash(e.id) },
      { g: e.title, icon: 'book', label: `Study / browse — ${e.title}`, run: () => renderStudy(e.id) },
      { g: e.title, icon: 'chart', label: `History — ${e.title}`, run: () => renderHistory(e.id) },
    );
  }
  modal(`<div class="pal-in">${ico('search')}<input id="palQ" placeholder="Type a command, page or exam…  (try “quick”, “review”, “#25”)" autocomplete="off"><kbd>Esc</kbd></div><div class="pal-list" id="palL"></div>`, m => {
    m.classList.add('palette');
    const q = $('#palQ', m), L = $('#palL', m); let sel = 0, shown = [];
    const draw = () => {
      const term = q.value.trim().toLowerCase();
      const num = term.match(/^#?(\d+)$/);
      shown = cmds.filter(c => !term || (c.label + ' ' + c.g).toLowerCase().includes(term));
      if (num) for (const e of S.exams) if (e.numbers.includes(+num[1])) shown.unshift({ g: 'Jump to question', icon: 'arrowR', label: `Practise question #${num[1]} — ${e.title}`, run: () => startSession(e.id, Object.assign(baseCfg(), { mode: 'ids', ids: [+num[1]] })) });
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      let lastG = null;
      L.innerHTML = shown.map((c, i) => `${c.g !== lastG ? `<div class="pal-group">${esc((lastG = c.g))}</div>` : ''}<div class="pal-item ${i === sel ? 'on' : ''}" data-i="${i}">${ico(c.icon)}<span>${esc(c.label)}</span>${c.hint ? `<span class="muted">${esc(c.hint)}</span>` : ''}</div>`).join('') || '<div class="empty-w">No matches</div>';
      L.querySelectorAll('[data-i]').forEach(el => { el.onclick = () => run(+el.dataset.i); el.onmousemove = () => { if (sel !== +el.dataset.i) { sel = +el.dataset.i; L.querySelectorAll('.pal-item').forEach(x => x.classList.toggle('on', +x.dataset.i === sel)); } }; });
      L.querySelector('.pal-item.on')?.scrollIntoView({ block: 'nearest' });
    };
    const run = i => { const c = shown[i]; if (!c) return; closeModal(); m.classList.remove('palette'); c.run(); };
    q.oninput = () => { sel = 0; draw(); };
    q.onkeydown = e => {
      if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') run(sel);
      else if (e.key === 'Escape') { closeModal(); m.classList.remove('palette'); }
    };
    draw(); q.focus();
  });
}
// close modal/palette on backdrop click; keep palette class tidy
$('#modalBack').addEventListener('mousedown', e => { if (e.target.id === 'modalBack' && $('#modal').classList.contains('palette')) { closeModal(); $('#modal').classList.remove('palette'); } });
const _closeModal = closeModal;
closeModal = function () { _closeModal(); $('#modal').classList.remove('palette'); }; // eslint-disable-line no-func-assign

/* ============================================================ EFFECTS */
let AC = null;
function audioCtx() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    // A silent, always-running source keeps Windows from putting the audio output to sleep,
    // which otherwise swallows the start of a short sound after a pause.
    const keep = AC.createConstantSource(), g = AC.createGain();
    g.gain.value = 0; keep.connect(g).connect(AC.destination); keep.start();
  }
  return AC;
}
// unlock / wake the audio on any click or key press so it is ready before the answer is checked
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => {
  if (!S.state.settings.sound) return;
  try { const c = audioCtx(); if (c.state !== 'running') c.resume(); } catch { /* no audio */ }
}, true));
function sfx(ok) {
  if (!S.state.settings.sound) return;
  let c;
  try { c = audioCtx(); } catch { return; }
  const play = () => {
    try {
      // schedule relative to the clock at play time, slightly ahead, so a slow redraw can't make it silent
      const t = c.currentTime + .03, notes = ok ? [[660, 0], [990, .09]] : [[220, 0], [175, .11]];
      for (const [f, d] of notes) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(ok ? .13 : .16, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .24);
        o.connect(g).connect(c.destination); o.start(t + d); o.stop(t + d + .26);
      }
    } catch { /* audio not available */ }
  };
  // run after the current work (the question redraw) has finished
  const go = () => setTimeout(play, 0);
  if (c.state !== 'running') c.resume().then(go, go); else go();
}
function celebrate() {
  if (!S.state.settings.confetti) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#5b8cff', '#a855f7', '#22c55e', '#f59e0b', '#f43f5e', '#06b6d4', '#ffffff'];
  const P = Array.from({ length: 170 }, (_, i) => ({
    x: innerWidth * (i % 2 ? .2 : .8), y: innerHeight * .75, vx: (Math.random() - .5) * 15 + (i % 2 ? 4 : -4), vy: -Math.random() * 17 - 7,
    s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: cols[i % cols.length], sh: i % 3,
  }));
  const t0 = performance.now();
  cancelAnimationFrame(celebrate._raf);
  const step = now => {
    const el = now - t0; ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of P) {
      p.vy += .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - el / 3200); ctx.fillStyle = p.c;
      if (p.sh === 0) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else if (p.sh === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.6, 0, 7); ctx.fill(); } else ctx.fillRect(-p.s / 6, -p.s / 2, p.s / 3, p.s);
      ctx.restore();
    }
    if (el < 3300) celebrate._raf = requestAnimationFrame(step); else ctx.clearRect(0, 0, cv.width, cv.height);
  };
  celebrate._raf = requestAnimationFrame(step);
}

/* ============================================================ EXAM COUNTDOWN */
function examCountdownHtml() {
  const st = S.state.settings;
  if (!st.examDate) return '';
  const d = new Date(st.examDate + 'T09:00:00'), days = Math.ceil((d - new Date()) / 864e5);
  const e = S.exams.find(x => x.id === st.examFor);
  if (days < 0) return '';
  let plan = '';
  if (e) { const m = mastery(e), left = m.total - m.mastered; plan = days > 0 ? ` · ${Math.ceil(left / days)} questions/day to cover the ${left} not yet mastered` : ''; }
  return `<div class="exam-countdown">${ico('calendar')} ${days === 0 ? 'Exam day — good luck! 🍀' : `${days} day${days === 1 ? '' : 's'} until ${e ? esc(e.title) : 'your exam'}`}${plan}</div>`;
}

/* ============================================================ READ ALOUD */
function speakQuestion(q) {
  if (!window.speechSynthesis) { toast('Read aloud is not available on this PC'); return; }
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
  const s = S.sess, keys = (s && s.opt[q.n]) || q.options.map(o => o.k), byKey = Object.fromEntries(q.options.map(o => [o.k, o]));
  let text = q.stem.filter(x => x.t === 'text').map(x => x.v).join('. ');
  if (q.options.length) text += '. ' + keys.map((k, i) => `${LETTERS[i]}. ${byKey[k].v}`).join('. ');
  const u = new SpeechSynthesisUtterance(text.replace(/_{2,}/g, ' blank '));
  u.rate = 1.02; speechSynthesis.speak(u);
}

/* ============================================================ SHORTCUTS */
function showShortcuts() {
  const k = (keys, what) => `${keys.map(x => `<kbd>${x}</kbd>`).join(' ')}<span>${what}</span>`;
  modal(`<div class="upd-head"><div class="t-ico tint-blue">${ico('keyboard')}</div><h2 style="margin:0">Keyboard shortcuts</h2></div>
    <div class="keys-grid" style="margin-top:16px">
      ${k(['Ctrl', 'K'], 'Search pages, exams and actions — type #25 to jump to a question')}
      ${k(['A–J'], 'Select an answer (or 1–9)')}${k(['Enter'], 'Next / check the answer in training mode')}
      ${k(['←', '→'], 'Previous / next question')}${k(['M'], 'Mark the question for later')}
      ${k(['N'], 'Write a personal note')}${k(['R'], 'Read the question aloud')}
      ${k(['Right-click'], 'Cross out an answer you have ruled out')}
      ${k(['Space'], 'Flip a flashcard')}${k(['1', '2'], "Flashcards: didn't know / knew it")}
      ${k(['?'], 'Show this help')}
    </div><div class="modal-actions"><button class="primary" id="kClose">Got it</button></div>`, m => { $('#kClose', m).onclick = closeModal; });
}

/* ============================================================ UPDATER */
const UPD = { info: null, pending: null, busy: false, noticed: false, snoozeUntil: 0 };
async function updaterInit() {
  if (!API.get_info) return;
  try { UPD.info = await API.get_info(); } catch { return; }
  const wn = S.state.settings.whatsNew;
  if (wn && wn.version === UPD.info.version) { delete S.state.settings.whatsNew; persist(); setTimeout(() => showWhatsNew(wn), 700); }
  if (!UPD.info.frozen) return; // running from source: nothing to update
  setTimeout(() => checkForUpdate(false), 4000);
  setInterval(() => checkForUpdate(false), 2 * 60e3); // cheap check (github.com redirect, not the rate-limited API)
  setInterval(maybeOfferUpdate, 30e3);
  let lastFocus = 0;
  window.addEventListener('focus', () => { if (Date.now() - lastFocus > 45e3) { lastFocus = Date.now(); checkForUpdate(false); } });
}
async function checkForUpdate(manual) {
  if (UPD.busy) return;
  if (manual && !UPD.info?.frozen) { toast('Updates work in the installed DumpsPlayer.exe'); return; }
  const r = await API.check_update();
  if (!r.ok) { if (manual) toast('Could not check for updates — ' + (r.error || 'no connection')); return; }
  if (!r.available) { if (manual) toast(`✔ You have the latest version (${r.current})`); return; }
  UPD.pending = r;
  if (manual) UPD.snoozeUntil = 0;
  maybeOfferUpdate();
}
// instant notice from the release channel: check now, and again shortly in case GitHub is still publishing
window.onUpdatePush = () => {
  window.__pushCount = (window.__pushCount || 0) + 1;
  [0, 15e3, 45e3, 120e3].forEach(ms => setTimeout(() => { if (!UPD.pending) checkForUpdate(false); }, ms));
};
const inActiveExam = () => S.view === 'exam' && S.sess && !S.sess.review;
function maybeOfferUpdate() {
  const r = UPD.pending;
  if (!r || UPD.busy || Date.now() < UPD.snoozeUntil) return;
  if (inActiveExam()) { if (!UPD.noticed) { UPD.noticed = true; showUpdateBanner(r); } return; }
  if (S.view === 'results' && Date.now() - (S.viewSince || 0) < 45e3) return; // let them see their score first
  if (!$('#modalBack').classList.contains('hidden')) return; // don't cover another dialog (e.g. retry offer); try again in a minute
  $('#updBanner')?.remove();
  runUpdate(r);
}
function showUpdateBanner(r) {
  $('#updBanner')?.remove();
  const b = document.createElement('div'); b.id = 'updBanner';
  b.innerHTML = `<div class="t-ico tint-blue" style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none">${ico('download')}</div>
    <div><b>Version ${esc(r.latest)} is available</b><span class="muted">Finish your exam first — the update installs automatically when you are done.</span></div>
    <button class="ghost x" title="Hide">${ico('x')}</button>`;
  b.querySelector('.x').onclick = () => b.remove();
  document.body.appendChild(b);
}
function notesHtml(md) {
  const lines = String(md || '').replace(/\r/g, '').split('\n');
  let html = '', inList = false;
  for (const raw of lines) {
    const l = raw.trim();
    const li = l.match(/^[-*]\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${esc(li[1]).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (!l) continue;
    const h = l.match(/^#+\s+(.*)/);
    html += h ? `<h4>${esc(h[1])}</h4>` : `<p style="margin:4px 0">${esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`;
  }
  return html + (inList ? '</ul>' : '') || '<span class="muted">Improvements and fixes.</span>';
}
window.onUpdateProgress = (done, total) => {
  const bar = $('#updBar'); if (!bar) return;
  const pct = total ? Math.round(done / total * 100) : 0;
  bar.style.width = pct + '%';
  $('#updStat').textContent = `Downloading… ${(done / 1048576).toFixed(1)} of ${(total / 1048576).toFixed(1)} MB (${pct}%)`;
};
async function runUpdate(r) {
  UPD.busy = true;
  modal(`<div class="upd-head"><div class="t-ico tint-blue">${ico('download')}</div><div><h2 style="margin:0">Updating Dumps Player</h2>
      <div class="muted">${esc(UPD.info.version)} → <b style="color:var(--text)">${esc(r.latest)}</b></div></div></div>
    <div class="upd-notes"><b>What's new</b>${notesHtml(r.notes)}</div>
    <div class="pbar"><div id="updBar"></div></div>
    <div class="row" style="margin-top:8px"><span id="updStat" class="muted small">Starting download…</span></div>
    <div class="modal-actions" id="updAct"></div>`);
  S.state.settings.whatsNew = { version: r.latest, notes: r.notes };
  persist(true);
  const res = await API.download_update(r.url, r.size || 0, r.digest || null);
  if (!res.ok) {
    UPD.busy = false; delete S.state.settings.whatsNew; persist();
    $('#updStat').textContent = 'Update failed: ' + res.error;
    $('#updAct').innerHTML = `<button id="uLater">Later</button><button class="primary" id="uRetry">Try again</button>`;
    $('#uLater').onclick = () => { closeModal(); UPD.snoozeUntil = Date.now() + 30 * 60e3; };
    $('#uRetry').onclick = () => runUpdate(r);
    return;
  }
  let n = 5;
  const tick = () => {
    $('#updStat').innerHTML = `Downloaded ✔ — restarting in <b class="countdown">${n}</b>s…`;
    if (n-- <= 0) { clearInterval(t); install(); }
  };
  const install = async () => {
    clearInterval(t);
    $('#updStat').textContent = 'Installing — Dumps Player will reopen in a moment…';
    $('#updAct').innerHTML = '';
    await persist(true);
    const ir = await API.install_update();
    if (!ir.ok) {
      UPD.busy = false; delete S.state.settings.whatsNew; persist();
      $('#updStat').textContent = 'Could not install: ' + ir.error;
      $('#updAct').innerHTML = `<button id="uPage">Download manually</button><button class="primary" id="uClose">Close</button>`;
      $('#uPage').onclick = () => API.open_url(r.page); $('#uClose').onclick = () => { closeModal(); UPD.snoozeUntil = Date.now() + 6 * 3600e3; };
    }
  };
  $('#updAct').innerHTML = `<button class="primary" id="uNow">Restart now</button>`;
  $('#uNow').onclick = install;
  const t = setInterval(tick, 1000); tick();
}
function showWhatsNew(wn) {
  modal(`<div class="upd-head"><div class="t-ico tint-green">${ico('star')}</div><div><h2 style="margin:0">Updated to ${esc(wn.version)} 🎉</h2><div class="muted">Here's what's new</div></div></div>
    <div class="upd-notes">${notesHtml(wn.notes)}</div><div class="modal-actions"><button class="primary" id="wnOk">Let's go</button></div>`, m => { $('#wnOk', m).onclick = closeModal; });
  celebrate();
}

/* ===================================================== LICENSE GATE + SYNC */
function renderLicenseGate(err) {
  document.body.classList.remove('focus');
  $('#nav').innerHTML = '';
  setTopInfo('');
  $('#view').innerHTML = `<div class="gate"><div class="gate-card">
    <div class="glogo">${ico('key')}</div>
    <h2>Activate Dumps Player</h2>
    <div class="muted">Enter the license key you were given. It works on this one computer.</div>
    <input id="licKey" class="key-in" placeholder="DP-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false" value="">
    <div class="gate-msg ${err ? 'err' : ''}" id="licMsg">${err ? esc(err) : ''}</div>
    <button class="primary big" id="licGo" style="width:100%;justify-content:center">${ico('check')} Activate</button>
    <div class="muted small" style="margin-top:14px">No key? Ask whoever manages your team's exams.</div>
  </div></div>`;
  const inp = $('#licKey'), go = $('#licGo');
  setTimeout(() => inp.focus(), 50);
  inp.onkeydown = e => { if (e.key === 'Enter') go.click(); };
  go.onclick = async () => {
    const key = inp.value.trim();
    if (!key) { inp.focus(); return; }
    go.disabled = true; go.innerHTML = `<span class="spin"></span> Activating…`;
    const r = await API.activate_license(key);
    if (!r.ok) {
      go.disabled = false; go.innerHTML = `${ico('check')} Activate`;
      $('#licMsg').textContent = r.error || 'Could not activate.'; $('#licMsg').classList.add('err');
      return;
    }
    $('#licMsg').classList.remove('err'); $('#licMsg').textContent = 'Activated — loading your exams…';
    S.cloud = await API.cloud_status();
    await startLibrarySync(false);           // first sync: pull allowed exams, push local ones
    await refreshExams();
    renderNav('home'); renderHome(); updaterInit();
  };
}

let SYNC = { busy: false, timer: null, focusHooked: false, liveT: null };
// Live push from the team backend (exam uploaded, access changed, license revoked): sync at once.
window.onLibraryEvent = () => { clearTimeout(SYNC.liveT); SYNC.liveT = setTimeout(() => { if (S.cloud?.activated) startLibrarySync(true); }, 400); };
// What the library pages show. The background sync redraws only when this changes.
const librarySig = () => JSON.stringify([S.exams.map(e => [e.id, e.version, e.title, e.count, e.meta?.vendor].join(':')).sort(), S.folders || [], S.cloud?.label || '']);
// Redraw the open page in place: same vendor, search text, cursor and scroll position, and no fade-in.
function redrawQuietly() {
  const v = $('#view'), old = $('#libSearch'), scrolled = [v, v.querySelector('.page'), document.scrollingElement].map(x => x ? x.scrollTop : 0);
  const typing = old && document.activeElement === old ? [old.selectionStart, old.selectionEnd] : null;
  if (S.view === 'library') renderLibrary(S.libVendor, old ? old.value : ''); else navigate(S.view);
  v.querySelectorAll('.fade-in').forEach(x => x.classList.remove('fade-in'));
  [v, v.querySelector('.page'), document.scrollingElement].forEach((x, i) => { if (x) x.scrollTop = scrolled[i]; });
  const box = $('#libSearch');
  if (typing && box) { box.focus(); box.setSelectionRange(...typing); }
}
async function startLibrarySync(background) {
  if (!API.sync_library || SYNC.busy) return;
  SYNC.busy = true;
  if (!background) syncIndicator('Syncing your library…');
  let r;
  try { r = await API.sync_library(); } catch { r = { ok: false, offline: true }; }
  SYNC.busy = false;
  syncIndicator('');
  if (!r) return;
  if (r.revoked) { await API.sign_out?.(); S.cloud = { cloud: true, activated: false }; renderLicenseGate('Your license was turned off. Contact your admin.'); return; }
  const shown = librarySig();
  if (r.ok && r.folders && r.folders.length) S.folders = r.folders;  // authoritative folder list from the sync
  if (r.ok && r.label && r.label !== S.state.settings.candidate) { S.state.settings.candidate = r.label; if (S.cloud) S.cloud.label = r.label; persist(); }
  if (r.ok) {
    // the library is a live view of the Drive: always re-fetch the catalog, but re-draw only a real change
    const before = S.exams.map(e => `${e.id}:${e.version}`).sort().join('|');
    await refreshExams(true);   // the sync already brought the folders
    const after = S.exams.map(e => `${e.id}:${e.version}`).sort().join('|');
    if (librarySig() !== shown && ['home', 'library', 'review', 'stats'].includes(S.view)) redrawQuietly();
    if (before && after !== before) toast('Your library was updated', 2600);
  }
  // keep in sync: a cheap "did anything change?" poll every 15s, plus on window focus and on push
  if (!SYNC.timer) SYNC.timer = setInterval(pollLibrary, 15e3);
  if (!SYNC.focusHooked) { SYNC.focusHooked = true; window.addEventListener('focus', () => { if (S.cloud?.activated) startLibrarySync(true); }); }
}
// One lightweight call. Compares the library to what's actually on this PC, so it syncs both
// when something new appears AND when a past download was missed (self-healing).
async function pollLibrary() {
  if (SYNC.busy || !API.poll_changes || !S.cloud?.activated) return;
  let r;
  try { r = await API.poll_changes(); } catch { return; }
  if (!r) return;
  if (r.revoked) { await API.sign_out?.(); S.cloud = { cloud: true, activated: false }; renderLicenseGate('Your license was turned off. Contact your admin.'); return; }
  if (!r.ok) return;                      // offline: keep what we have
  const localSig = S.exams.map(e => `${e.cloudId || e.meta?.code || e.id}:${e.version || e.meta?.version || ''}`).sort().join('|');
  if (r.sig !== localSig) startLibrarySync(true);   // library and local disagree -> full sync (downloads what's missing)
}
function syncIndicator(text) {
  let el = $('#syncInd');
  if (!text) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'syncInd'; el.className = 'sync-pill muted small'; el.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:30;background:var(--panel-solid);border:1px solid var(--line);border-radius:99px;padding:6px 12px;box-shadow:var(--shadow-sm)'; document.body.appendChild(el); }
  el.innerHTML = `<span class="spin"></span> ${esc(text)}`;
}
