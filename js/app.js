// =====================================================================
//  APEX app — munkautasítás-nézet, csapatchat, MVR, titkok
// =====================================================================
import { api, huError } from './backend.js';
import { JOBS, ORGS, OPS, findJob } from './data.js';
import { renderBoard } from './board.js';
import { openGame } from './game.js';
import { SECRETS, found, unlock, toast, chime, confetti, keyWatcher, consoleHello } from './eggs.js';
import { initEffects, transformOutgoing } from './troll.js';

let adminMod;
async function openAdminPanel() {
  if (me.rank < 9) return toast('Ehhez adminisztrátori jog kell. 🔒', 2500, 'err');
  adminMod ||= await import('./admin.js');
  adminMod.openAdmin({ api, me, toast, chime, getOnline: () => state.online });
}

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => (n || '?').split(/[\s._-]+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- belépés ellenőrzése ----------
const me = await api.me().catch(() => null);
if (!me) { location.replace('index.html'); throw new Error('nincs belépve'); }

const state = {
  channels: [], channel: 'altalanos', msgs: [], unread: {}, profiles: new Map(),
  job: JOBS[0], tabs: ['cover', 'fa', 'sel'], op: 'sel', zoom: null, rot: 0, totalRot: 0,
  layers: { visual: true, assembly: true, polarity: true, quality: true },
  pen: false, ink: {}, redo: {}, parts: null, online: [],
};
state.profiles.set(me.id, me);

// =====================================================================
//  FELSŐ SÁV
// =====================================================================
const orgSel = $('#org');
for (const o of ORGS) orgSel.add(new Option(o, o));
orgSel.value = ORGS.includes(me.organization) ? me.organization : ORGS[0];
orgSel.addEventListener('change', () => toast(`Szervezet: <b>${esc(orgSel.value)}</b>`));

function paintUser() {
  $('#role span').textContent = me.role_label;
  $('#role i').style.background = me.role_color;
  $('#role').title = `Beosztás: ${me.role_label}`;
  $('#uname').textContent = me.username;
  $('#m-name').textContent = me.username;
  $('#m-meta').textContent = me.role_label;
  $('#m-color').value = me.color || '#2f855a';
  $('#mAdmin').hidden = me.rank < 9;
  $('#composer')?.classList.toggle('muted', isMuted());
}
const isMuted = () => !!me.muted_until && new Date(me.muted_until) > new Date();
paintUser();
// kaszinó egyenleg a felső sávban (ha a kaszinó adatbázisa még nincs beállítva, csendben kimarad)
api.casino?.('casino_state').then(st => {
  if (!st) return;
  $('#czBal').textContent = Math.floor(st.balance).toLocaleString('hu-HU');
  $('#czDot').hidden = !st.daily_ready;
}).catch(() => {});
if (api.mode === 'demo') { const p = $('#modePill'); p.hidden = false; p.textContent = 'Demó mód'; p.title = 'Nincs Supabase beállítva: az adatok csak ebben a böngészőben tárolódnak.'; }

const umenu = $('#umenu');
$('#user').addEventListener('click', e => { e.stopPropagation(); umenu.hidden = !umenu.hidden; });
document.addEventListener('click', e => {
  if (!e.target.closest('#umenu')) umenu.hidden = true;
  if (!e.target.closest('.chat-top')) $('#chanList').hidden = true;
  if (!e.target.closest('#pop') && !e.target.closest('.cmp')) $('#pop').hidden = true;
});
$('#m-color').addEventListener('change', async e => {
  try { await api.updateMe({ color: e.target.value }); me.color = e.target.value; toast('Szín elmentve.'); renderMsgs(); }
  catch (err) { toast(huError(err), 3000, 'err'); }
});
umenu.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  umenu.hidden = true;
  if (act === 'logout') { await api.signOut(); location.replace('index.html'); }
  if (act === 'admin') openAdminPanel();
  if (act === 'secrets') showSecrets();
  if (act === 'scores') showScores();
  if (act === 'keys') showKeys();
  if (act === 'night') toggleNight();
  if (act === 'casino') location.href = 'casino.html';
});

// ---- keresés (és néhány titok) ----
$('#search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#q').value.trim(), type = $('#stype').value;
  if (!q) return;
  const up = q.toUpperCase();
  if (up === '42') { unlock('answer'); toast('42. A kérdés viszont továbbra is ismeretlen. 🐬', 4500); spinPage(); return; }
  if (up === '1337') { hackerMode(); return; }
  if (up === 'REFLOW' || up === 'NYOMVONAL') { launchGame(); return; }
  if (up === 'UDVAR' || up === 'YARD') { launchLobby(); return; }
  if (up === 'UDVAR3D' || up === 'APEX3D' || up === '3D') { launchLobby3d(); return; }
  if (type === 'ref') { if (!highlightRef(up)) toast(`A(z) <b>${esc(up)}</b> nem szerepel ezen a rajzon.`, 3000, 'err'); return; }
  const job = findJob(q);
  if (!job) { toast(`Nincs ilyen ${type === 'pn' ? 'cikkszám' : 'munkaszám'}: <b>${esc(q)}</b>. Próbáld: ${JOBS.map(j => j.job).join(', ')}`, 5200, 'err'); shake($('#q')); return; }
  openJob(job);
});
function shake(el) { el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 300 }); }

// =====================================================================
//  NÉZETEK (Work Instruction / MVR)
// =====================================================================
function moveInk() {
  const on = $('.sn-tab.on'), ink = $('#snInk');
  ink.style.left = on.offsetLeft + 'px'; ink.style.width = on.offsetWidth + 'px';
}
$$('.sn-tab').forEach(b => b.addEventListener('click', () => {
  $$('.sn-tab').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  $('#viewWi').hidden = b.dataset.view !== 'wi';
  $('#viewMvr').hidden = b.dataset.view !== 'mvr';
  moveInk();
  if (b.dataset.view === 'mvr') loadMvrLog();
}));

// bal oldali panel
$('#expand').addEventListener('click', () => { document.body.classList.toggle('wide'); setTimeout(fitZoom, 480); });
const toggleSide = () => document.body.classList.toggle('side-open');
$('#burger').addEventListener('click', toggleSide);
$('#vMenu').addEventListener('click', () => { if (innerWidth <= 900) toggleSide(); else { document.body.classList.toggle('wide'); setTimeout(fitZoom, 480); } });
$('#sideHead').addEventListener('click', () => { $$('.sn-tab')[0].click(); setDocTab('cover'); });

// =====================================================================
//  MUNKAUTASÍTÁS-NÉZET
// =====================================================================
function openJob(job) {
  state.job = job; state.tabs = ['cover', 'fa', 'sel']; state.rot = 0;
  $('#q').value = job.job;
  setDocTab('sel', true);
  toast(`Betöltve: <b>${job.job}</b> · ${esc(job.pn)}`);
}
function renderTabs() {
  const el = $('#doctabs');
  el.innerHTML = state.tabs.map(op => `<div class="dt ${op === state.op ? 'on' : ''}" role="tab" aria-selected="${op === state.op}" data-op="${op}" tabindex="0">${OPS[op].tab}${OPS[op].closable ? `<button class="x" aria-label="${OPS[op].tab} bezárása">✖</button>` : ''}</div>`).join('');
}
$('#doctabs').addEventListener('click', e => {
  const tab = e.target.closest('.dt'); if (!tab) return;
  const op = tab.dataset.op;
  if (e.target.closest('.x')) {
    tab.classList.add('closing');
    setTimeout(() => {
      state.tabs = state.tabs.filter(t => t !== op);
      if (state.op === op) setDocTab(state.tabs[state.tabs.length - 1]); else renderTabs();
    }, 230);
    return;
  }
  setDocTab(op);
});
$('#doctabs').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.op) setDocTab(e.target.dataset.op); });

function setDocTab(op, force) {
  if (!state.tabs.includes(op)) state.tabs.push(op);
  if (op === state.op && !force) { renderTabs(); return; }
  state.op = op; renderTabs(); renderPage();
}

const LOGO_SVG = `<svg viewBox="0 0 52 40"><rect x="2" y="4" width="11" height="32" fill="#3a9d5d"/><path d="M17 36 L30 4 L43 36" fill="none" stroke="#3a9d5d" stroke-width="7" stroke-linejoin="bevel"/><rect x="24" y="22" width="12" height="5" fill="#3a9d5d"/></svg>`;

function renderPage() {
  const page = $('#page'), j = state.job, op = state.op;
  page.classList.remove('swap'); void page.offsetWidth; page.classList.add('swap');
  $('#vDoc').textContent = j.doc;
  state.parts = null;
  if (op === 'cover') {
    page.innerHTML = `
      <div class="ph"><div class="ph-logo">${LOGO_SVG}</div><div class="ph-pn"><b>PN: ${j.pn}</b><span>${j.desc}</span></div><div class="ph-op">Fedlap</div><div class="ph-pg">1/1</div></div>
      <div class="cover">
        <h2>${j.job}</h2>
        <p class="cv-sub">Munkautasítás-csomag, ${j.doc} dokumentum, ${j.rev} revízió</p>
        <table>
          <tr><td>Cikkszám</td><td>${j.pn}</td></tr>
          <tr><td>Megnevezés</td><td>${j.desc}</td></tr>
          <tr><td>Mennyiség</td><td>${j.qty} db</td></tr>
          <tr><td>Gyártósor</td><td>${j.line}</td></tr>
          <tr><td>Forraszkeret</td><td>${j.frame}</td></tr>
          <tr><td>Határidő</td><td>${j.due}</td></tr>
          <tr><td>Megnyitotta</td><td>${esc(me.username)} (${esc(me.role_label)})</td></tr>
        </table>
        <div class="steps">
          <div class="step" data-open="sel"><b>91 Szelektív</b><span>Csatlakozók szelektív forrasztása, J2 vizuális ellenőrzése.</span></div>
          <div class="step" data-open="fa"><b>100 Végszerelés</b><span>Mechanikai szerelés, polaritás- és minőségellenőrzés.</span></div>
        </div>
      </div>`;
    page.querySelectorAll('[data-open]').forEach(s => s.addEventListener('click', () => setDocTab(s.dataset.open)));
  } else {
    const { svg, parts } = renderBoard(j, op);
    state.parts = parts;
    const title = op === 'sel' ? `Forraszkeret azonosító: ${j.frame}` : 'Szerelési oldal: TOP · Csavarok nyomatéka: 0,45 Nm';
    const bottom = op === 'sel' ? 'A panel betöltési iránya' : 'A pirossal jelölt alkatrészeknél kettős polaritás-ellenőrzés';
    page.innerHTML = `
      <div class="ph"><div class="ph-logo">${LOGO_SVG}</div><div class="ph-pn"><b>PN: ${j.pn}</b><span>${j.desc}</span></div><div class="ph-op">${OPS[op].title}</div><div class="ph-pg">1/1</div></div>
      <div class="legend">
        <button data-l="visual" style="color:#00c8e0"><i style="background:#00f0ff"></i>Vizuális ellenőrzés</button>
        <button data-l="assembly" style="color:#16b832"><i style="background:#20d23a"></i>Összeszerelés</button>
        <button data-l="polarity" style="color:#e00000"><i style="background:#ff2626"></i>Polaritás ellenőrzés</button>
        <button data-l="quality" style="color:#f2994a"><i style="background:#f2994a"></i>Minőség</button>
      </div>
      <p class="pt">${title}</p>
      ${svg}
      <p class="pb">${bottom}</p>
      ${op === 'sel' ? '<svg class="parrow" viewBox="0 0 190 20"><path d="M2 10 H180" stroke="#111" stroke-width="2"/><path d="M170 3 L186 10 L170 17 Z" fill="#111"/></svg>' : ''}`;
    page.querySelectorAll('.legend button').forEach(b => {
      const l = b.dataset.l;
      b.classList.toggle('off', !state.layers[l]);
      page.querySelector(`.layer[data-layer="${l}"]`)?.classList.toggle('off', !state.layers[l]);
      b.addEventListener('click', () => {
        state.layers[l] = !state.layers[l];
        b.classList.toggle('off', !state.layers[l]);
        page.querySelector(`.layer[data-layer="${l}"]`)?.classList.toggle('off', !state.layers[l]);
      });
    });
    restoreInk();
  }
  applyTransform();
}

// ---- alkatrész-tooltip és menü ----
const tip = $('#tip'), pop = $('#pop');
$('#page').addEventListener('pointermove', e => {
  const c = e.target.closest('.cmp');
  if (!c || state.pen) { tip.hidden = true; return; }
  tip.hidden = false;
  tip.innerHTML = `<b>${c.dataset.ref}</b>${esc(c.dataset.val)}`;
  tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px';
});
$('#page').addEventListener('pointerleave', () => tip.hidden = true);
$('#page').addEventListener('click', e => {
  const c = e.target.closest('.cmp');
  if (!c || state.pen || dragMoved) return;
  const ref = c.dataset.ref;
  pop.innerHTML = `<h4>${ref}</h4><p>${esc(c.dataset.val)}</p>
    <button data-a="mention">Megemlítés a chatben</button>
    <button data-a="copy">Azonosító másolása</button>
    <button data-a="mark">Kiemelés a rajzon</button>`;
  pop.hidden = false;
  pop.style.left = Math.min(e.clientX + 8, innerWidth - 220) + 'px';
  pop.style.top = Math.min(e.clientY + 8, innerHeight - 160) + 'px';
  pop.onclick = ev => {
    const a = ev.target.dataset.a; if (!a) return;
    pop.hidden = true;
    if (a === 'mention') { const i = $('#input'); i.value = (i.value ? i.value.trimEnd() + ' ' : '') + ref + ' '; i.focus(); autosize(); if (innerWidth <= 900) document.body.classList.add('side-open'); }
    if (a === 'copy') navigator.clipboard?.writeText(ref).then(() => toast(`Kimásolva: <b>${ref}</b>`));
    if (a === 'mark') highlightRef(ref);
  };
});
// varázsfüst: dupla katt a C951-re
$('#page').addEventListener('dblclick', e => {
  const c = e.target.closest('.cmp');
  if (c?.dataset.ref === 'C951') magicSmoke(c);
});

function highlightRef(ref) {
  if (state.op === 'cover') setDocTab('sel');
  const p = state.parts?.get(ref);
  const marks = $('#page .board .marks');
  if (!p || !marks) return false;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2, r = Math.max(p.w, p.h) / 2 + 8;
  marks.innerHTML = `<rect class="mark-box" x="${p.x - 3}" y="${p.y - 3}" width="${p.w + 6}" height="${p.h + 6}" rx="3"/>
    <circle class="mark-ring" cx="${cx}" cy="${cy}" r="${r}" style="transform-origin:${cx}px ${cy}px"/>`;
  const el = $(`#page .cmp[data-ref="${ref}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  if (innerWidth <= 900) document.body.classList.remove('side-open');
  clearTimeout(highlightRef.t); highlightRef.t = setTimeout(() => marks.innerHTML = '', 6000);
  return true;
}

function magicSmoke(c) {
  if (c.dataset.smoked) return;
  c.dataset.smoked = 1;
  const p = state.parts.get('C951'), marks = $('#page .board .marks');
  chime([180, 120, 90], .15, 'sawtooth', .05);
  c.style.transition = 'filter .4s'; c.style.filter = 'brightness(.25) sepia(1)';
  let puffs = '';
  for (let i = 0; i < 9; i++) {
    const x = p.x + p.w / 2 + (Math.random() - .5) * 20, d = (i * .18).toFixed(2);
    puffs += `<circle class="smoke" cx="${x}" cy="${p.y + 10}" r="4" fill="#8a8f94" opacity="0">
      <animate attributeName="cy" from="${p.y + 10}" to="${p.y - 90 - Math.random() * 40}" dur="2.4s" begin="${d}s" fill="freeze"/>
      <animate attributeName="r" from="4" to="${16 + Math.random() * 12}" dur="2.4s" begin="${d}s" fill="freeze"/>
      <animate attributeName="opacity" values="0;.75;0" dur="2.4s" begin="${d}s" fill="freeze"/></circle>`;
  }
  marks.insertAdjacentHTML('beforeend', puffs);
  unlock('smoke');
  toast('💨 Kiengedted a varázsfüstöt. Az alkatrészek ettől működtek.', 4500);
  setTimeout(() => { c.style.filter = ''; delete c.dataset.smoked; marks.querySelectorAll('.smoke').forEach(s => s.remove()); }, 6000);
}

// ---- nagyítás, forgatás ----
const wrap = $('#pageWrap'), canvas = $('#canvas');
function fitZoom() {
  const avail = canvas.clientWidth - 24;
  const w = state.rot % 180 ? $('#page').offsetHeight : 1600;
  state.zoom = Math.max(.2, Math.min(2.5, avail / w));
  applyTransform();
}
function applyTransform() {
  if (state.zoom == null) return;
  wrap.style.zoom = state.zoom;
  $('#zVal').textContent = Math.round(state.zoom * 100) + '%';
  const page = $('#page');
  page.style.transform = `rotate(${state.rot}deg)`;
  const side = state.rot % 180 !== 0;
  const d = side ? (1600 - page.offsetHeight) / 2 : 0;
  page.style.margin = side ? `${d}px ${-d}px` : '';
}
const zoomBy = f => { state.zoom = Math.max(.2, Math.min(3, state.zoom * f)); applyTransform(); };
$('#zIn').onclick = () => zoomBy(1.15);
$('#zOut').onclick = () => zoomBy(1 / 1.15);
$('#fit').onclick = fitZoom;
$('#rot').onclick = rotate;
function rotate() {
  state.rot = (state.rot + 90) % 360; state.totalRot += 90;
  applyTransform();
  if (state.totalRot >= 1440) { state.totalRot = 0; unlock('dizzy'); toast('😵‍💫 Szédülsz már?', 3000); spinPage(); }
}
function spinPage() { $('#page').animate([{ transform: `rotate(${state.rot}deg)` }, { transform: `rotate(${state.rot + 360}deg)` }], { duration: 1200, easing: 'cubic-bezier(.65,0,.2,1)' }); }
canvas.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08); } }, { passive: false });
let lastCW = 0;
new ResizeObserver(() => {
  const w = canvas.clientWidth;
  if (Math.abs(w - lastCW) < 24) return; // görgetősáv megjelenése ne okozzon ugrálást
  lastCW = w;
  if (!state.userZoomed) fitZoom();
}).observe(canvas);
['zIn', 'zOut'].forEach(id => $('#' + id).addEventListener('click', () => state.userZoomed = true));
$('#fit').addEventListener('click', () => state.userZoomed = false);

// húzással mozgatás
let drag = null, dragMoved = false;
canvas.addEventListener('pointerdown', e => {
  if (state.pen || e.button !== 0 || e.target.closest('.legend,.step')) return;
  drag = { x: e.clientX, y: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop }; dragMoved = false;
});
addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) { dragMoved = true; canvas.classList.add('panning'); }
  canvas.scrollLeft = drag.sl - dx; canvas.scrollTop = drag.st - dy;
});
addEventListener('pointerup', () => { drag = null; canvas.classList.remove('panning'); setTimeout(() => dragMoved = false, 0); });

// ---- jelölő toll ----
const docKey = () => state.job.job + ':' + state.op;
$('#pen').onclick = () => {
  state.pen = !state.pen;
  $('#pen').setAttribute('aria-pressed', state.pen);
  canvas.classList.toggle('inking', state.pen);
  toast(state.pen ? 'Jelölés bekapcsolva: rajzolj a rajzra.' : 'Jelölés kikapcsolva.', 2200);
};
let stroke = null;
function svgPoint(svg, e) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
$('#page').addEventListener('pointerdown', e => {
  if (!state.pen) return;
  const svg = e.target.closest('svg.board'); if (!svg) return;
  e.preventDefault();
  const p = svgPoint(svg, e);
  stroke = { svg, d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`, el: document.createElementNS('http://www.w3.org/2000/svg', 'path') };
  svg.querySelector('.ink').appendChild(stroke.el);
  svg.setPointerCapture?.(e.pointerId);
});
$('#page').addEventListener('pointermove', e => {
  if (!stroke) return;
  const p = svgPoint(stroke.svg, e);
  stroke.d += ` L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  stroke.el.setAttribute('d', stroke.d);
});
addEventListener('pointerup', () => {
  if (!stroke) return;
  (state.ink[docKey()] ||= []).push(stroke.d);
  state.redo[docKey()] = [];
  stroke = null;
});
function restoreInk() {
  const g = $('#page .board .ink'); if (!g) return;
  g.innerHTML = (state.ink[docKey()] || []).map(d => `<path d="${d}"/>`).join('');
}
$('#undo').onclick = () => { const a = state.ink[docKey()]; if (a?.length) { (state.redo[docKey()] ||= []).push(a.pop()); restoreInk(); } };
$('#redo').onclick = () => { const r = state.redo[docKey()]; if (r?.length) { (state.ink[docKey()] ||= []).push(r.pop()); restoreInk(); } };

$('#dl').onclick = () => {
  const svg = $('#page svg.board');
  if (!svg) return toast('A fedlapnak nincs rajza. Nyisd meg a 91 vagy a 100 fület.', 3000);
  const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${state.job.doc}_${OPS[state.op].tab.replace(/\s+/g, '_')}.svg` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#print').onclick = () => print();
$('#more').onclick = e => {
  pop.innerHTML = `<button data-a="night">Éjszakai mód</button><button data-a="layers">Minden réteg be</button><button data-a="secrets">Titkok</button><button data-a="keys">Billentyűparancsok</button>`;
  pop.hidden = false;
  const r = e.currentTarget.getBoundingClientRect();
  pop.style.left = Math.min(r.left - 160, innerWidth - 220) + 'px'; pop.style.top = r.bottom + 6 + 'px';
  e.stopPropagation();
  pop.onclick = ev => {
    const a = ev.target.dataset.a; pop.hidden = true;
    if (a === 'night') toggleNight();
    if (a === 'layers') { for (const k in state.layers) state.layers[k] = true; renderPage(); }
    if (a === 'secrets') showSecrets();
    if (a === 'keys') showKeys();
  };
};

// =====================================================================
//  CHAT
// =====================================================================
const msgsEl = $('#msgs'), input = $('#input');
const fmtTime = d => new Date(d).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
const fmtDay = d => {
  const x = new Date(d), t = new Date(), y = new Date(Date.now() - 864e5);
  if (x.toDateString() === t.toDateString()) return 'Ma';
  if (x.toDateString() === y.toDateString()) return 'Tegnap';
  return x.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' });
};
const REF_RE = /\b(?:TP|CR|R|C|U|J|L|Q)\d{1,4}\b/g;

function format(text) {
  const parts = String(text).split(/(`[^`]+`)/g);
  return parts.map(p => {
    if (/^`[^`]+`$/.test(p)) return `<code>${esc(p.slice(1, -1))}</code>`;
    let s = esc(p);
    s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    s = s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\bLF\d{9}\b/g, m => `<button class="jb" data-job="${m}">${m}</button>`);
    s = s.replace(/(^|[\s(])@([A-Za-z0-9._-]{3,24})/g, (m, pre, u) => `${pre}<span class="at ${u.toLowerCase() === me.username.toLowerCase() ? 'me' : ''}">@${u}</span>`);
    s = s.replace(/(<a [^>]*>.*?<\/a>)|\b(?:TP|CR|R|C|U|J|L|Q)\d{1,4}\b/g, (m, link) => link || `<button class="rf" data-ref="${m}">${m}</button>`);
    return s.replace(/\n/g, '<br>');
  }).join('');
}
const mentionsMe = t => new RegExp(`@${me.username.replace(/[.]/g, '\\.')}\\b`, 'i').test(t);

function msgHtml(m, prev) {
  const p = m.profile, sys = !m.user_id || m.local;
  const name = sys ? 'Apex rendszer' : (p?.username || 'Törölt felhasználó');
  const cont = prev && prev.user_id === m.user_id && !prev.local && !m.local && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3 && fmtDay(prev.created_at) === fmtDay(m.created_at);
  const mine = m.user_id === me.id;
  let body;
  if (m.content.startsWith('/me ')) body = `<span class="me-act">${esc(p?.username || '')} ${format(m.content.slice(4))}</span>`;
  else body = format(m.content);
  const reacts = groupReacts(m.reactions || []);
  const canDel = !m.local && (mine || me.rank >= 5);
  return `<div class="msg ${cont ? 'cont' : ''} ${mine ? 'mine' : ''} ${!mine && mentionsMe(m.content) ? 'mention' : ''}" data-id="${m.id}">
    <div class="av ${sys ? 'sys' : ''}" style="background:${sys ? '' : (p?.color || '#888')}" title="${esc(name)}">${sys ? 'A' : initials(name)}</div>
    <div class="mh"><b title="${esc(p?.username || '')}">${esc(name)}</b>${!sys && p?.rank >= 9 ? '<span class="crown" title="Adminisztrátor">👑</span>' : ''}${!sys && p?.title ? `<span class="title-chip">${esc(p.title)}</span>` : ''}${sys ? '<span class="badge" style="background:#1d3a2d">Rendszer</span>' : p ? `<span class="badge" style="background:${p.role_color}">${esc(p.role_label)}</span>` : ''}<time datetime="${m.created_at}" title="${new Date(m.created_at).toLocaleString('hu-HU')}">${fmtTime(m.created_at)}</time></div>
    <div class="mb"><div class="bubble">${body}</div>${reacts}</div>
    ${m.local ? '' : `<div class="tools">${['👍', '✅', '👀', '😂', '🔥'].map(e => `<button data-react="${e}" title="Reakció">${e}</button>`).join('')}${canDel ? '<button data-del title="Törlés">🗑</button>' : ''}</div>`}
  </div>`;
}
function groupReacts(list) {
  if (!list.length) return '';
  const g = {};
  for (const r of list) (g[r.emoji] ||= []).push(r.user_id);
  return `<div class="reacts">${Object.entries(g).map(([e, us]) => `<button class="${us.includes(me.id) ? 'on' : ''}" data-react="${e}" title="${us.length} reakció">${e} ${us.length}</button>`).join('')}</div>`;
}
function renderMsgs(keepScroll) {
  if (!state.msgs.length) { msgsEl.innerHTML = '<div class="empty">Még nincs üzenet ebben a csatornában.<br>Írd meg az elsőt!</div>'; return; }
  let html = '', lastDay = '', prev = null;
  for (const m of state.msgs) {
    const day = fmtDay(m.created_at);
    if (day !== lastDay) { html += `<div class="day">${day}</div>`; lastDay = day; prev = null; }
    html += msgHtml(m, prev); prev = m;
  }
  msgsEl.innerHTML = html;
  if (!keepScroll) msgsEl.scrollTop = msgsEl.scrollHeight;
}
function appendMsg(m) {
  if (state.msgs.some(x => x.id === m.id)) return;
  const nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 120;
  const prev = state.msgs[state.msgs.length - 1];
  state.msgs.push(m);
  msgsEl.querySelector('.empty')?.remove();
  if (!prev || fmtDay(prev.created_at) !== fmtDay(m.created_at)) msgsEl.insertAdjacentHTML('beforeend', `<div class="day">${fmtDay(m.created_at)}</div>`);
  msgsEl.insertAdjacentHTML('beforeend', msgHtml(m, prev));
  if (nearBottom || m.user_id === me.id) msgsEl.scrollTop = msgsEl.scrollHeight;
}
function sysMsg(content) { appendMsg({ id: 'l' + Date.now() + Math.random(), local: true, user_id: null, content, created_at: new Date().toISOString(), reactions: [] }); }

async function loadChannels() {
  state.channels = await api.channels();
  if (!state.channels.find(c => c.id === state.channel)) state.channel = state.channels[0]?.id;
  renderChanList();
}
function renderChanList() {
  const cur = state.channels.find(c => c.id === state.channel);
  $('#chanName').textContent = cur?.name || '—';
  $('#chanList').innerHTML = state.channels.map(c => `<li role="option" data-ch="${c.id}" aria-selected="${c.id === state.channel}"><span class="hash">#</span><div>${esc(c.name)}<small>${esc(c.description || '')}</small></div>${state.unread[c.id] ? `<span class="cnt">${state.unread[c.id]}</span>` : c.min_rank > 0 ? '<span class="lock" title="Vezetői csatorna">🔒</span>' : ''}</li>`).join('');
  $('#unreadDot').hidden = !Object.values(state.unread).some(Boolean);
}
$('#chanBtn').addEventListener('click', () => { $('#chanList').hidden = !$('#chanList').hidden; });
$('#chanList').addEventListener('click', e => { const li = e.target.closest('[data-ch]'); if (li) { $('#chanList').hidden = true; switchChannel(li.dataset.ch); } });

async function switchChannel(id) {
  state.channel = id; state.unread[id] = 0; renderChanList();
  msgsEl.innerHTML = '<div class="empty">Betöltés…</div>';
  try {
    state.msgs = await api.messages(id);
    for (const m of state.msgs) if (m.profile) state.profiles.set(m.user_id, m.profile);
    renderMsgs();
  } catch (err) { msgsEl.innerHTML = `<div class="empty">Nem sikerült betölteni: ${esc(huError(err))}</div>`; }
}

// ---- interakciók az üzeneteken ----
msgsEl.addEventListener('click', async e => {
  const rf = e.target.closest('.rf'); if (rf) { if (!highlightRef(rf.dataset.ref)) toast(`A(z) <b>${rf.dataset.ref}</b> nincs ezen a rajzon.`, 2500); return; }
  const jb = e.target.closest('.jb'); if (jb) { const j = findJob(jb.dataset.job); j ? openJob(j) : toast('Ez a munkaszám nincs a rendszerben.', 2500, 'err'); return; }
  const msgEl = e.target.closest('.msg'); if (!msgEl) return;
  const id = Number(msgEl.dataset.id), m = state.msgs.find(x => x.id === id);
  const rb = e.target.closest('[data-react]');
  if (rb && m) {
    const emoji = rb.dataset.react, mine = (m.reactions || []).some(r => r.emoji === emoji && r.user_id === me.id);
    rb.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 250 });
    try { await api.react(id, emoji, mine); } catch (err) { toast(huError(err), 3000, 'err'); }
    return;
  }
  if (e.target.closest('[data-del]') && m) {
    if (!confirm('Törlöd ezt az üzenetet?')) return;
    try { await api.remove(id); removeMsg(id); } catch (err) { toast(huError(err), 3000, 'err'); }
  }
});
function removeMsg(id) {
  const el = msgsEl.querySelector(`.msg[data-id="${id}"]`);
  state.msgs = state.msgs.filter(m => m.id !== id);
  if (el) { el.classList.add('gone'); setTimeout(() => renderMsgs(true), 300); }
}

// ---- küldés, parancsok ----
const COMMANDS = [
  ['/help', 'parancsok listája'], ['/me', 'cselekvés harmadik személyben'], ['/roll', 'kockadobás (pl. /roll 20)'],
  ['/flip', 'pénzfeldobás'], ['/kave', 'kávészünet'], ['/party', 'ünneplés'], ['/shrug', '¯\\_(ツ)_/¯'],
  ['/muszak', 'mennyi van hátra a műszakból'], ['/buzz', 'megböksz valakit (/buzz @név)'], ['/clear', 'nézet ürítése (csak nálad)'],
];
async function send(text) {
  const ch = state.channel;
  const [cmd, ...rest] = text.split(' '), arg = rest.join(' ').trim();
  const c = cmd.toLowerCase();
  if (c.startsWith('/')) {
    if (c === '/help') { sysMsg('**Parancsok:** ' + COMMANDS.map(([k, d]) => `\`${k}\` ${d}`).join(' · ') + '\nTipp: az alkatrész-azonosítókra (pl. U12) és munkaszámokra kattintani is lehet.'); return; }
    if (c === '/clear') { state.msgs = []; renderMsgs(); return; }
    if (c === '/muszak') { sysMsg(shiftLeft()); return; }
    if (c === '/reflow' || c === '/nyomvonal') { launchGame(); return; }
    if (c === '/admin') { openAdminPanel(); return; }
    if (c === '/udvar' || c === '/cigiszunet') { launchLobby(); return; }
    if (c === '/udvar3d' || c === '/3d') { launchLobby3d(); return; }
    if (c === '/sudo') {
      if (api.mode !== 'demo') { sysMsg('Szép próbálkozás. 😏 Ez az incidens jelentve lett az adminnak. (Nem, nem lett.)'); return; }
      await api.admin.sudo(); Object.assign(me, await api.me()); paintUser(); confetti(120);
      sysMsg('⚡ **Demó módban** mostantól adminisztrátor vagy. A felhasználói menüben megjelent az **Admin panel**. (Élesben ez nem működik.)'); return;
    }
    if (c === '/roll') { const n = Math.max(2, Math.min(1000, parseInt(arg) || 6)); text = `🎲 dobott egyet: **${1 + Math.floor(Math.random() * n)}** (1–${n})`; }
    else if (c === '/flip') text = `🪙 feldobott egy érmét: **${Math.random() < .5 ? 'Fej' : 'Írás'}**`;
    else if (c === '/kave') { text = '☕ kávészünetre ment, mindjárt jön.'; unlock('coffee'); coffee(); }
    else if (c === '/party') { text = '🎉 bulit hirdetett!' + (arg ? ' ' + arg : ''); unlock('party'); confetti(); }
    else if (c === '/shrug') text = (arg ? arg + ' ' : '') + '¯\\_(ツ)_/¯';
    else if (c === '/buzz') {
      const who = arg.replace('@', '').trim();
      if (!who) { sysMsg('Használat: `/buzz @felhasználónév`'); return; }
      room?.signal({ type: 'buzz', to: who.toLowerCase() });
      text = `📳 megbökte @${who}-t`;
    }
    else if (c === '/me') { if (!arg) return; text = '/me ' + arg; }
    else { sysMsg(`Ismeretlen parancs: \`${esc(c)}\`. Írd be: \`/help\``); return; }
  }
  if (isMuted()) { sysMsg(`🤐 Le vagy némítva eddig: **${new Date(me.muted_until).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}**. Addig csak olvasni tudsz.`); return; }
  if (!c.startsWith('/')) text = transformOutgoing(text);
  const before = state.msgs.length;
  $('.send').classList.remove('fly'); void $('.send').offsetWidth; $('.send').classList.add('fly');
  try {
    await api.send(ch, text);
    // ha a valós idejű frissítés nem érkezik meg, töltsük újra
    await sleep(1500);
    if (state.channel === ch && state.msgs.length === before) switchChannel(ch);
  } catch (err) { toast(huError(err), 3500, 'err'); input.value = text; }
}
function shiftLeft() {
  const n = new Date(), h = n.getHours() + n.getMinutes() / 60;
  const end = h >= 6 && h < 14 ? 14 : h >= 14 && h < 22 ? 22 : (h >= 22 ? 30 : 6);
  const left = end - h, hh = Math.floor(left), mm = Math.round((left - hh) * 60);
  const name = end === 14 ? 'délelőttös' : end === 22 ? 'délutános' : 'éjszakás';
  return `⏱️ A(z) ${name} műszakból hátra van még **${hh} óra ${mm} perc**.${left < .5 ? ' Már csak egy kicsit kell kibírni!' : ''}`;
}
function coffee() {
  const cup = document.createElement('div');
  cup.textContent = '☕';
  Object.assign(cup.style, { position: 'fixed', left: '50%', top: '50%', fontSize: '90px', zIndex: 9999, pointerEvents: 'none', transform: 'translate(-50%,-50%)' });
  document.body.appendChild(cup);
  cup.animate([{ transform: 'translate(-50%,-30%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-120%) scale(.9)', opacity: 0 }], { duration: 1800, easing: 'ease-out' }).onfinish = () => cup.remove();
}

$('#composer').addEventListener('submit', e => {
  e.preventDefault();
  const t = input.value.trim(); if (!t) return;
  input.value = ''; autosize(); hideSuggest();
  send(t);
});
input.addEventListener('keydown', e => {
  if (!$('#suggest').hidden && ['ArrowDown', 'ArrowUp', 'Tab', 'Enter'].includes(e.key)) {
    const items = $$('#suggest li'); let i = items.findIndex(li => li.classList.contains('on'));
    if (e.key === 'ArrowDown') { e.preventDefault(); i = (i + 1) % items.length; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); i = (i - 1 + items.length) % items.length; }
    else { e.preventDefault(); items[Math.max(0, i)]?.click(); return; }
    items.forEach((li, k) => li.classList.toggle('on', k === i));
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); }
  if (e.key === 'Escape' && !$('#suggest').hidden) { e.stopPropagation(); hideSuggest(); }
});
function autosize() { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; }
let lastTyping = 0;
input.addEventListener('input', () => {
  autosize(); suggest();
  if (Date.now() - lastTyping > 2000 && input.value.trim() && !input.value.startsWith('/')) { lastTyping = Date.now(); room?.typing(state.channel); }
});
function suggest() {
  const v = input.value, box = $('#suggest');
  let items = [];
  if (/^\/\w*$/.test(v)) items = COMMANDS.filter(([k]) => k.startsWith(v.toLowerCase())).map(([k, d]) => ({ html: `<b>${k}</b><span>${esc(d)}</span>`, val: k + ' ' }));
  const at = v.match(/@([A-Za-z0-9._-]*)$/);
  if (at) {
    const users = [...new Map([...state.profiles.values(), ...state.online].filter(Boolean).map(p => [p.username, p])).values()];
    items = users.filter(u => u.username?.toLowerCase().startsWith(at[1].toLowerCase()) && u.username !== me.username && u.username.toLowerCase() !== at[1].toLowerCase()).slice(0, 6)
      .map(u => ({ html: `<b>@${esc(u.username)}</b><span>${esc(u.role_label || '')}</span>`, val: v.slice(0, -at[0].length) + '@' + u.username + ' ' }));
  }
  if (!items.length) return hideSuggest();
  box.innerHTML = items.map((it, i) => `<li class="${i ? '' : 'on'}" data-v="${esc(it.val)}">${it.html}</li>`).join('');
  box.hidden = false;
  box.querySelectorAll('li').forEach(li => li.onclick = () => { input.value = li.dataset.v; hideSuggest(); input.focus(); });
}
function hideSuggest() { $('#suggest').hidden = true; }

// ---- valós idő ----
api.live({
  onMessage(m) {
    if (m.profile) state.profiles.set(m.user_id, m.profile);
    if (m.channel_id === state.channel) appendMsg(m);
    else if (state.channels.some(c => c.id === m.channel_id)) { state.unread[m.channel_id] = (state.unread[m.channel_id] || 0) + 1; renderChanList(); }
    if (m.user_id !== me.id) {
      if (mentionsMe(m.content)) { chime([988, 1319]); toast(`💬 <b>${esc(m.profile?.username || 'Valaki')}</b> megemlített a #${esc(m.channel_id)} csatornán.`, 4500); }
      else if (m.channel_id === state.channel && document.hidden) chime([660], .06);
      if (m.content.startsWith('🎉')) confetti(90);
      clearTyping(m.user_id);
    }
  },
  onDelete(id) { if (state.msgs.some(m => m.id === id)) removeMsg(id); },
  onReaction(r) {
    const m = state.msgs.find(x => x.id === r.message_id); if (!m) return;
    m.reactions = (m.reactions || []).filter(x => !(x.user_id === r.user_id && x.emoji === r.emoji));
    if (!r.removed) m.reactions.push({ emoji: r.emoji, user_id: r.user_id });
    const el = msgsEl.querySelector(`.msg[data-id="${m.id}"] .mb`);
    if (el) { el.querySelector('.reacts')?.remove(); el.insertAdjacentHTML('beforeend', groupReacts(m.reactions)); }
  },
});

const typers = new Map();
function renderTyping() {
  const names = [...typers.values()].filter(t => t.channel === state.channel).map(t => t.username);
  $('#typing').innerHTML = names.length ? `${esc(names.join(', '))} ír <i></i><i></i><i></i>` : '';
}
function clearTyping(id) { const t = typers.get(id); if (t) { clearTimeout(t.timer); typers.delete(id); renderTyping(); } }
const room = api.room(me, {
  onPresence(list) {
    state.online = list.filter(Boolean);
    const uniq = [...new Map(state.online.map(p => [p.id, p])).values()];
    $('#onlineTxt').textContent = `${uniq.length} online`;
    $('#stack').innerHTML = uniq.slice(0, 4).map(p => `<i style="background:${p.color || '#888'}" title="${esc(p.username)}">${initials(p.username)}</i>`).join('');
    $('#onlineList').innerHTML = uniq.map(p => `<li><i class="dot"></i>${esc(p.username)}${p.id === me.id ? ' (te)' : ''}<span>${esc(p.role_label || '')}</span></li>`).join('');
  },
  onTyping(t) {
    if (t.id === me.id) return;
    clearTyping(t.id);
    typers.set(t.id, { ...t, timer: setTimeout(() => clearTyping(t.id), 3500) });
    renderTyping();
  },
  onSignal(s) {
    if (s.type === 'buzz' && s.to === me.username.toLowerCase()) {
      const c = $('#chat'); c.classList.remove('buzz'); void c.offsetWidth; c.classList.add('buzz');
      chime([200, 260, 200, 260], .07, 'square', .04);
      toast(`📳 <b>${esc(s.from)}</b> megbökött!`, 3500);
    }
  },
});
// ---- admin események (troll effektek, némítás, közlemény sáv, kirúgás) ----
initEffects({
  api, me, toast, chime, confetti,
  onKick() {
    toast('👢 Az adminisztrátor kijelentkeztetett. Viszlát!', 2500, 'err');
    setTimeout(async () => { await api.signOut(); location.replace('index.html'); }, 2200);
  },
  onMuted(until, minutes) {
    me.muted_until = until; paintUser();
    if (minutes > 0) { toast(`🤐 Az admin lenémított ${minutes} percre. Addig csak olvasni tudsz.`, 5000, 'err'); chime([300, 200], .1, 'square', .05); }
    else toast('🗣 Újra írhatsz a chatbe!', 3500);
  },
  async onProfile(id) {
    api.forget(id);
    if (id === me.id) {
      const fresh = await api.me().catch(() => null);
      if (fresh) { const oldRank = me.rank; Object.assign(me, fresh); paintUser(); if (fresh.rank !== oldRank) { toast(`🎖 Új beosztásod: <b>${esc(me.role_label)}</b>`, 4500); loadChannels(); } }
    }
    const p = await api.profile(id).catch(() => null);
    if (p) { state.profiles.set(id, p); state.msgs.forEach(m => { if (m.user_id === id) m.profile = p; }); renderMsgs(true); }
  },
  onChannels() { loadChannels(); },
  onCleared(ch) { if (ch === state.channel) switchChannel(ch); },
});

$('#online').addEventListener('click', () => { const l = $('#onlineList'); l.hidden = !l.hidden; $('#online').setAttribute('aria-expanded', !l.hidden); });

// =====================================================================
//  MVR
// =====================================================================
$('#mvrForm [name=job]').value = state.job.job;
$('#mvrForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f));
  const checks = ['c1', 'c2', 'c3', 'c4'].filter(k => d[k]).length;
  const text = `📋 **MVR** · ${d.station}\nMunkaszám: ${d.job} · Keret: ${d.frame}\nForrasz: ${d.temp} °C · Előmelegítés: ${d.pre} °C · Szalag: ${d.speed} mm/s\nEllenőrzések: ${checks}/4 ✅` + (d.note?.trim() ? `\nMegjegyzés: ${d.note.trim()}` : '');
  const st = $('#mvrStatus'); st.textContent = 'Küldés…';
  try {
    await api.send('muszakatadas', text);
    st.textContent = 'Rögzítve, elküldve a #műszakátadás csatornára.';
    chime([523, 784]); f.querySelectorAll('[type=checkbox]').forEach(c => c.checked = false); f.note.value = '';
    setTimeout(loadMvrLog, 600);
  } catch (err) { st.textContent = huError(err); }
});
async function loadMvrLog() {
  try {
    const list = (await api.messages('muszakatadas', 100)).filter(m => m.content.startsWith('📋')).slice(-8).reverse();
    $('#mvrLog').innerHTML = list.length ? list.map(m => `<li><small>${esc(m.profile?.username || '')} · ${new Date(m.created_at).toLocaleString('hu-HU')}</small>${format(m.content)}</li>`).join('') : '<li>Még nincs bejegyzés.</li>';
  } catch { $('#mvrLog').innerHTML = '<li>Nem sikerült betölteni.</li>'; }
}

// =====================================================================
//  TITKOK ÉS MODÁLOK
// =====================================================================
function modal(html) {
  $('#modalBody').innerHTML = html; $('#modal').hidden = false;
  $('#modal .modal-x').focus();
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('.modal-x')) $('#modal').hidden = true; });

function showSecrets() {
  const f = found(), ids = Object.keys(SECRETS), n = ids.filter(i => f[i]).length;
  modal(`<h2>Titkok</h2><p class="lead">Megtaláltál ${n}-at a ${ids.length}-ből.${n === ids.length ? ' Minden titkot felfedeztél! 🏆' : ''}</p>
    <div class="progress"><i style="width:0"></i></div>
    <ul class="secrets">${ids.map(i => f[i]
      ? `<li class="got"><i>🔓</i><b>${SECRETS[i].title}</b><span>Feloldva: ${new Date(f[i]).toLocaleDateString('hu-HU')}</span></li>`
      : `<li><i>🔒</i><b>???</b><span>${SECRETS[i].hint}</span></li>`).join('')}</ul>`);
  requestAnimationFrame(() => $('#modal .progress i').style.width = (n / ids.length * 100) + '%');
}
async function showScores() {
  modal('<h2>Nyomvonal ranglista</h2><p class="lead">Betöltés…</p>');
  try {
    const rows = await api.topScores();
    modal(`<h2>Nyomvonal ranglista</h2><p class="lead">${rows.length ? 'A legjobb eredmények játékosonként.' : 'Még senki nem játszott. Vajon hol lehet a játék?'}</p>
      <ol class="scores">${rows.map(r => `<li>${esc(r.profile?.username || '—')}<b>${r.score}</b></li>`).join('')}</ol>`);
  } catch (err) { modal(`<h2>Ranglista</h2><p class="lead">${esc(huError(err))}</p>`); }
}
function showKeys() {
  modal(`<h2>Billentyűparancsok</h2><p class="lead">Gyorsabban megy, ha nem kell egérhez nyúlni.</p>
    <div class="kbd">
      <span><kbd>/</kbd></span><span>Ugrás a chat beviteli mezőjébe</span>
      <span><kbd>Ctrl</kbd> + <kbd>K</kbd></span><span>Keresés munkaszámra</span>
      <span><kbd>+</kbd> <kbd>−</kbd></span><span>Nagyítás, kicsinyítés</span>
      <span><kbd>0</kbd></span><span>Oldal illesztése</span>
      <span><kbd>R</kbd></span><span>Rajz forgatása</span>
      <span><kbd>P</kbd></span><span>Jelölő toll</span>
      <span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></span><span>Fülek: Cover, 100 FA, 91 Selective</span>
      <span><kbd>?</kbd></span><span>Titkok</span>
      <span><kbd>Esc</kbd></span><span>Ablak bezárása</span>
    </div>
    <p class="lead" style="margin-top:16px">A chatben: <code>/help</code>. Alkatrész-azonosítót (pl. C951) írva az kattinthatóvá válik.</p>`);
}
$('#help').addEventListener('click', showKeys);

function toggleNight(on) {
  const v = on ?? !document.body.classList.contains('night');
  document.body.classList.toggle('night', v);
  localStorage.setItem('apex-night', v ? '1' : '');
}
if (localStorage.getItem('apex-night')) toggleNight(true);

function hackerMode() {
  unlock('hacker');
  document.body.classList.add('hacker');
  toast('&gt; HOZZÁFÉRÉS MEGADVA_', 3000);
  chime([1200, 900, 1200, 600], .05, 'square', .03);
  clearTimeout(hackerMode.t); hackerMode.t = setTimeout(() => document.body.classList.remove('hacker'), 12000);
}
function launchGame() { openGame({ api, unlock, toast, chime }); }
async function launchLobby() {
  const { openLobby } = await import('./lobby.js');
  $('#modal').hidden = true; umenu.hidden = true;
  openLobby({ api, me, toast, unlock, chime, onSwitch: launchLobby3d });
}
async function launchLobby3d() {
  $('#modal').hidden = true; umenu.hidden = true;
  try {
    const { openLobby3D } = await import('./lobby3d.js');
    openLobby3D({ api, me, toast, unlock, chime, onSwitch: launchLobby });
  } catch (e) { console.error(e); toast('A 3D udvar most nem tölthető be (internet kell hozzá).', 4000, 'warn'); }
}

// logó: 7 gyors kattintás = röntgen
let logoHits = 0, logoT;
$('#logo').addEventListener('click', () => {
  clearTimeout(logoT); logoT = setTimeout(() => logoHits = 0, 1600);
  if (++logoHits >= 7) {
    logoHits = 0;
    const on = $('#page').classList.toggle('xray');
    if (on) { unlock('xray'); toast('🩻 Röntgen mód. Hét kattintás, és látod a belsejét.', 3500); } else toast('Röntgen mód kikapcsolva.');
  }
});

// rejtett bejárat: dupla kattintás a „A panel betöltési iránya” nyílra (91 SELECTIVE fül) → ki az udvarra
$('#page').addEventListener('dblclick', e => { if (e.target.closest('.parrow, .pb')) launchLobby(); });

keyWatcher({
  konami: () => { unlock('konami'); launchGame(); },
  udvar: () => launchLobby(),
  apex3d: () => launchLobby3d(),
  nightshift: () => { toggleNight(); unlock('night'); toast(document.body.classList.contains('night') ? '🌙 Éjszakás műszak mód' : '☀️ Nappali mód'); },
});

addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || document.querySelector('.game-ov')) {
    if (e.key === 'Escape') e.target.blur?.();
    return;
  }
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#q').select(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k === '/') { e.preventDefault(); input.focus(); }
  else if (k === '+' || k === '=') { state.userZoomed = true; zoomBy(1.15); }
  else if (k === '-') { state.userZoomed = true; zoomBy(1 / 1.15); }
  else if (k === '0') { state.userZoomed = false; fitZoom(); }
  else if (k === 'r' || k === 'R') rotate();
  else if (k === 'p' || k === 'P') $('#pen').click();
  else if (k === '?') showSecrets();
  else if (k === 'Escape') { $('#modal').hidden = true; pop.hidden = true; document.body.classList.remove('side-open'); }
  else if (['1', '2', '3'].includes(k)) setDocTab(['cover', 'fa', 'sel'][+k - 1]);
});

// =====================================================================
//  INDULÁS
// =====================================================================
renderTabs();
renderPage();
moveInk();
addEventListener('resize', moveInk);
try { await loadChannels(); await switchChannel(state.channel); }
catch (err) { msgsEl.innerHTML = `<div class="empty">A chat nem érhető el: ${esc(huError(err))}</div>`; }
document.body.classList.remove('booting');
setTimeout(fitZoom, 60);
consoleHello();
const hr = new Date().getHours();
const night = hr >= 22 || hr < 5;
const greet = night ? 'Jó éjt' : hr < 10 ? 'Jó reggelt' : hr < 18 ? 'Szia' : 'Jó estét';
setTimeout(() => toast(`${greet}, <b>${esc(me.username)}</b>! ${night ? 'Jó éjszakás műszakot. 🌙' : 'Jó munkát ma.'}`, 3800), 700);
