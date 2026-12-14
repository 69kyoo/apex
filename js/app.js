// =====================================================================
//  APEX app — munkautasítás-nézet, csapatchat, MVR
// =====================================================================
import { api, huError } from './backend.js';
import { JOBS, ORGS, OPS, findJob } from './data.js';
import { renderBoard } from './board.js';
import { zoomBtnHtml, zoomCard, unzoomCard } from './pczoom.js?v=2';
import { parseReply, quoteHtml, jumpTo, replyBar } from './reply.js?v=1';
import { unlock, toast, chime, confetti, keyWatcher, consoleHello } from './eggs.js';
import { nameHtml, badgeOf, frameCls, bannerCls, bubbleCls, openShop, ownerCardHtml, isOwner } from './cosmetics.js';
import { initEffects, transformOutgoing, EFFECTS } from './troll.js';
import { levelChip, cardTierCls, cardTierStyle, cardLevelHtml, levelWatcher, openLadder } from './levels.js';
import { mountDm } from './dm.js?v=8';
import { parseImg, imgHtml, imgContent, previewText, sendImageFlow, wireImageInput } from './media.js';
import { cropImage } from './cropper.js';
import { mountNotifications, heartbeat, errorReporter } from './notify.js?v=4';
import { blinkTab } from './tabblink.js';
import { channelReceipts, watchBottom, reallyVisible, atBottom } from './receipts.js?v=6';
import { profileStats, openCompare } from './stats.js?v=2';
import { initCommunity, openHub, cardExtras, openGuestbook, parsePoll, pollHtml, createPoll } from './community/hub.js?v=1';

let adminMod;
async function openAdminPanel() {
  if (me.rank < 9) return toast('Ehhez adminisztrátori jog kell. 🔒', 2500, 'err');
  adminMod ||= await import('./admin.js');
  adminMod.openAdmin({ api, me, toast, chime, getOnline: () => state.online });
}

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// monogram: csak betűk/számok (emoji ne törje szét)
const initials = n => (String(n || '').match(/[\p{L}\p{N}]+/gu) || ['?']).map(w => Array.from(w)[0]).slice(0, 2).join('').toUpperCase();
const sleep = ms => new Promise(r => setTimeout(r, ms));
// megjelenített név (ha nincs beállítva, a felhasználónév)
const dname = p => p?.display_name || p?.username || 'Törölt felhasználó';
function avatarHtml(p, cls = 'av') {
  const n = dname(p), uid = p?.id ? ` data-uid="${esc(p.id)}"` : '';
  const fx = frameCls(p), uc = `--uc:${esc(p?.color || '#3a9d5d')}`;
  if (p?.avatar_url) return `<span class="${cls} has-img${fx}"${uid} style="${uc}" title="${esc(n)}"><img src="${esc(p.avatar_url)}" alt="" loading="lazy" decoding="async"></span>`;
  return `<span class="${cls}${fx}"${uid} style="background:${esc(p?.color || '#888')};${uc}" title="${esc(n)}">${initials(n)}</span>`;
}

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
  $('#uname').innerHTML = esc(dname(me)) + levelChip(me);
  $('#m-name').textContent = dname(me);
  $('#m-meta').textContent = `@${me.username} · ${me.role_label}`;
  const uav = $('#uAv'); uav.outerHTML = avatarHtml({ ...me, id: null }, 'u-av').replace('class="u-av', 'id="uAv" class="u-av');
  $('#user svg').style.display = 'none';
  $('#m-color').value = me.color || '#2f855a';
  $('#mAdmin').hidden = me.rank < 9;
  $('#mVault').hidden = me.rank < 9;
  $('#mAdminSec').hidden = me.rank < 9;
  $('#composer')?.classList.toggle('muted', isMuted());
}
const isMuted = () => !!me.muted_until && new Date(me.muted_until) > new Date();
paintUser();
// kaszinó egyenleg a felső sávban (ha a kaszinó adatbázisa még nincs beállítva, csendben kimarad)
api.casino?.('casino_state').then(st => {
  if (!st) return;
  $('#czBal').textContent = Math.floor(st.balance).toLocaleString('hu-HU');
  $('#czDot').hidden = !st.daily_ready;
  // új bejövő coin utalások (010_pay_freespin.sql)
  return api.casino('casino_inbox').then(rows => (rows || []).forEach(t => {
    const from = state.profiles.get(t.from_id)?.username || t.from_name || 'Valaki';
    toast(`🪙 <b>${esc(from)}</b> küldött neked <b>${Math.floor(t.amount).toLocaleString('hu-HU')} coint</b>${t.note ? `: „${esc(t.note)}”` : '.'}`, 6000);
  }));
}).catch(() => {});
// szintrendszer (012_levels.sql): elmaradt szintlépések megünneplése, jelvény frissítése
const lvWatch = levelWatcher({
  fetch: () => api.casino('level_pending'),
  onBalance: b => { $('#czBal').textContent = Math.floor(b).toLocaleString('hu-HU'); },
  onLevel: s => { try { room?.signal({ type: 'profile', id: me.id }); } catch {} },
});
lvWatch.check().then(s => { if (s && (s.xp !== me.xp || s.level !== me.level)) { me.xp = s.xp; me.level = s.level; paintUser(); } });
async function openLevels() {
  const s = lvWatch.state || await api.casino('level_pending').catch(() => null);
  if (!s) return toast('A szintrendszer még nincs beállítva.', 3000, 'err');
  openLadder(s, await api.casino('level_top').catch(() => []));
}
if (api.mode === 'demo') { const p = $('#modePill'); p.hidden = false; p.textContent = 'Demó mód'; p.title = 'Nincs Supabase beállítva: az adatok csak ebben a böngészőben tárolódnak.'; }

const umenu = $('#umenu');
$('#user').addEventListener('click', e => { e.stopPropagation(); umenu.hidden = !umenu.hidden; });
document.addEventListener('click', e => {
  if (!e.target.closest('#umenu')) umenu.hidden = true;
  if (!e.target.closest('.chat-top')) $('#chanList').hidden = true;
  if (!e.target.closest('#pop') && !e.target.closest('.cmp')) $('#pop').hidden = true;
});
$('#m-color').addEventListener('change', async e => {
  try { await api.updateMe({ color: e.target.value }); await refreshProfile(me.id); room?.retrack?.(); room?.signal({ type: 'profile', id: me.id }); toast('Szín elmentve.'); }
  catch (err) { toast(huError(err), 3000, 'err'); }
});
umenu.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  umenu.hidden = true;
  if (act === 'profile') openProfileEditor();
  if (act === 'troll') openTrollShop();
  if (act === 'shop') openCosmShop();
  if (act === 'shops') openShops();
  if (act === 'levels') openLevels();
  if (act === 'members') openMembers();
  if (act === 'logout') { await api.signOut(); location.replace('index.html'); }
  if (act === 'admin') openAdminPanel();
  if (act === 'keys') showKeys();
  if (act === 'night') toggleNight();
  const nav = u => (window.apexGo ? window.apexGo(u) : (location.href = u));
  if (act === 'casino') nav('casino.html');
  if (act === 'avatar3d') location.href = 'avatar.html';
  if (act === 'hangout') nav('hangout.html');
  if (act === 'community') openHub('home');
  if (act === 'compare') openCompare({ api, me, toast: (h, k) => toast(h, 3200, k || ''), skin: 'app', onProfile: showCard });
  if (act === 'vault') location.href = 'vault.html';
});

// ---- keresés (és néhány titok) ----
$('#search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#q').value.trim(), type = $('#stype').value;
  if (!q) return;
  const up = q.toUpperCase();
  if (up === '42') { unlock('answer'); toast('42. A kérdés viszont továbbra is ismeretlen. 🐬', 4500); spinPage(); return; }
  if (up === '1337') { hackerMode(); return; }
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
    if (a === 'mention' || a === 'buzz') $('#modal').hidden = true;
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
  pop.innerHTML = `<button data-a="night">Éjszakai mód</button><button data-a="layers">Minden réteg be</button><button data-a="aoi">3D vizsgálat (AOI)</button><button data-a="keys">Billentyűparancsok</button>`;
  pop.hidden = false;
  const r = e.currentTarget.getBoundingClientRect();
  pop.style.left = Math.min(r.left - 160, innerWidth - 220) + 'px'; pop.style.top = r.bottom + 6 + 'px';
  e.stopPropagation();
  pop.onclick = ev => {
    const a = ev.target.dataset.a; pop.hidden = true;
    if (a === 'night') toggleNight();
    if (a === 'layers') { for (const k in state.layers) state.layers[k] = true; renderPage(); }
    if (a === 'keys') showKeys();
    if (a === 'aoi') open3d();
  };
};

// 3D AOI-vizsgálat: a rajz részecskékből összeálló 3D panelként (js/inspect3d.js, Blender-modellek)
async function open3d() {
  pop.hidden = true; tip.hidden = true;
  const op = state.op === 'cover' ? 'fa' : state.op;
  const parts = state.parts || renderBoard(state.job, op).parts;
  const { openInspect3D } = await import('./inspect3d.js?v=1');
  openInspect3D({ job: state.job, parts, opTitle: OPS[op].title, unlock, toast, chime,
    mention: ref => { const i = $('#input'); i.value = (i.value ? i.value.trimEnd() + ' ' : '') + ref + ' '; i.focus(); autosize(); if (innerWidth <= 900) document.body.classList.add('side-open'); } });
}

// =====================================================================
//  CHAT
// =====================================================================
const msgsEl = $('#msgs'), input = $('#input');
const reply = replyBar($('#composer'), input);   // ↩ válasz egy üzenetre (reply.js)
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
    s = s.replace(/(^|[\s(])@([A-Za-z0-9._-]{1,24})/g, (m, pre, u) => `${pre}<span class="at ${u.toLowerCase() === me.username.toLowerCase() ? 'me' : ''}">@${u}</span>`);
    s = s.replace(/(<a [^>]*>.*?<\/a>)|\b(?:TP|CR|R|C|U|J|L|Q)\d{1,4}\b/g, (m, link) => link || `<button class="rf" data-ref="${m}">${m}</button>`);
    return s.replace(/\n/g, '<br>');
  }).join('');
}
const mentionsMe = t => new RegExp(`@${me.username.replace(/[.]/g, '\\.')}\\b`, 'i').test(t);

function msgHtml(m, prev) {
  const p = m.profile, sys = !m.user_id || m.local;
  const name = sys ? 'Apex rendszer' : dname(p);
  const cont = prev && prev.user_id === m.user_id && !prev.local && !m.local && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3 && fmtDay(prev.created_at) === fmtDay(m.created_at);
  const mine = m.user_id === me.id;
  let body;
  const rp = parseReply(m.content), txt = rp ? rp.rest : m.content;
  const im = parseImg(txt);
  const pl = !im && parsePoll(txt);
  if (im) body = imgHtml(im.url) + (im.caption ? `<span class="mcap">${format(im.caption)}</span>` : '');
  else if (pl) body = pollHtml(pl);
  else if (txt.startsWith('/me ')) body = `<span class="me-act">${esc(dname(p))} ${format(txt.slice(4))}</span>`;
  else body = format(txt);
  if (rp) body = quoteHtml(rp) + body;
  const reacts = groupReacts(m.reactions || []);
  const canDel = !m.local && (mine || me.rank >= 5);
  return `<div class="msg ${cont ? 'cont' : ''} ${mine ? 'mine' : ''} ${!mine && mentionsMe(m.content) ? 'mention' : ''}${sys ? '' : bubbleCls(p)}" data-id="${m.id}" style="--uc:${esc(p?.color || '#3a9d5d')}">
    ${sys ? '<div class="av sys" title="Apex rendszer">A</div>' : avatarHtml(p || { id: m.user_id })}
    <div class="mh"><b ${p ? `data-uid="${esc(p.id)}" class="who"` : ''} title="${p ? '@' + esc(p.username) : ''}">${sys ? esc(name) : nameHtml(p, name)}</b>${sys ? '' : badgeOf(p)}${!sys && p?.status_emoji ? `<span class="st-emo" title="${esc(p.status_text || '')}">${esc(p.status_emoji)}</span>` : ''}${!sys && p?.rank >= 9 ? '<span class="crown" title="Adminisztrátor">👑</span>' : ''}${!sys && p?.title ? `<span class="title-chip">${esc(p.title)}</span>` : ''}${sys ? '<span class="badge" style="background:#1d3a2d">Rendszer</span>' : p ? `<span class="badge" style="background:${p.role_color}">${esc(p.role_label)}</span>` : ''}<time datetime="${m.created_at}" title="${new Date(m.created_at).toLocaleString('hu-HU')}">${fmtTime(m.created_at)}</time></div>
    <div class="mb"><div class="bubble">${body}</div>${reacts}${mine && !m.local ? `<span class="rc-slot" data-rc="${m.id}"></span>` : ''}</div>
    ${m.local ? '' : `<div class="tools">${['👍', '✅', '👀', '😂', '🔥'].map(e => `<button data-react="${e}" title="Reakció">${e}</button>`).join('')}${!sys ? '<button data-reply title="Válasz">↩</button>' : ''}${canDel ? '<button data-del title="Törlés">🗑</button>' : ''}</div>`}
  </div>`;
}
function groupReacts(list) {
  if (!list.length) return '';
  const g = {};
  for (const r of list) (g[r.emoji] ||= []).push(r.user_id);
  const names = us => us.map(id => id === me.id ? 'te' : dname(state.profiles.get(id))).join(', ');
  return `<div class="reacts">${Object.entries(g).map(([e, us]) => `<button class="${us.includes(me.id) ? 'on' : ''}" data-react="${e}" aria-label="${e} – ${esc(names(us))}">${e} ${us.length}</button>`).join('')}</div>`;
}
function renderMsgs(keepScroll) {
  if (!state.msgs.length) { msgsEl.innerHTML = '<div class="empty">Csend van, mint hétfő reggel a soron.<br>Írd meg az első üzenetet!</div>'; return; }
  let html = '', lastDay = '', prev = null;
  for (const m of state.msgs) {
    const day = fmtDay(m.created_at);
    if (day !== lastDay) { html += `<div class="day">${day}</div>`; lastDay = day; prev = null; }
    html += msgHtml(m, prev); prev = m;
  }
  msgsEl.innerHTML = html;
  if (!keepScroll) msgsEl.scrollTop = msgsEl.scrollHeight;
  paintReceipts();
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
  if (m.user_id === me.id) paintReceipts();
  setTimeout(tryRead, 300);
}

// ---- olvasási visszajelzés: ki látta a saját üzeneteidet (025) ----
const rc = channelReceipts({ api, me, nameOf: id => dname(state.profiles.get(id)) , onChange: ch => { if (ch === state.channel) paintReceipts(); }, onRead: ch => notes?.readLink('ch:' + ch) });
function paintReceipts() {
  const slots = [...msgsEl.querySelectorAll('.rc-slot[data-rc]')];
  msgsEl.querySelectorAll('.rc-line').forEach(x => x.remove());
  slots.forEach((el, i) => { el.innerHTML = ''; });
  const last = slots.at(-1);
  if (last) last.closest('.mb')?.insertAdjacentHTML('beforeend', `<div class="rc-line">${rc.summary(state.channel, Number(last.dataset.rc))}</div>`);
  // a nem ismert olvasók profilját betöltjük (a névhez)
  rc.seen(state.channel, 0).forEach(r => { if (!state.profiles.has(r.user_id)) profileOf(r.user_id).then(() => paintReceipts()); });
}
// csak akkor jelöljük olvasottnak, ha a csatorna valóban látszik és az alján vagyunk
function tryRead() {
  if (!reallyVisible(msgsEl) || !atBottom(msgsEl)) return;
  const last = [...state.msgs].reverse().find(m => typeof m.id === 'number');
  if (last) rc.mark(state.channel, last.id);
}
watchBottom(msgsEl, tryRead);
function sysMsg(content) { appendMsg({ id: 'l' + Date.now() + Math.random(), local: true, user_id: null, content, created_at: new Date().toISOString(), reactions: [] }); }

async function loadChannels() {
  state.channels = await api.channels(); // a #kaszinó csatorna is látszik: innen is lehet írni a kaszinó chatjébe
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
  reply.clear();
  state.channel = id; state.unread[id] = 0; renderChanList();
  msgsEl.innerHTML = '<div class="empty">Betöltés…</div>';
  try {
    state.msgs = await api.messages(id);
    for (const m of state.msgs) if (m.profile) state.profiles.set(m.user_id, m.profile);
    renderMsgs();
    rc.load(id);
    setTimeout(tryRead, 400);
  } catch (err) { msgsEl.innerHTML = `<div class="empty">Nem sikerült betölteni: ${esc(huError(err))}</div>`; }
}

// ---- interakciók az üzeneteken ----
msgsEl.addEventListener('click', async e => {
  const rf = e.target.closest('.rf'); if (rf) { if (!highlightRef(rf.dataset.ref)) toast(`A(z) <b>${rf.dataset.ref}</b> nincs ezen a rajzon.`, 2500); return; }
  const jb = e.target.closest('.jb'); if (jb) { const j = findJob(jb.dataset.job); j ? openJob(j) : toast('Ez a munkaszám nincs a rendszerben.', 2500, 'err'); return; }
  const who = e.target.closest('[data-uid]'); if (who) { e.stopPropagation(); showCard(who.dataset.uid, who); return; }
  const rq = e.target.closest('[data-rq]'); if (rq) { if (!jumpTo(msgsEl, rq.dataset.rq)) toast('Az eredeti üzenet már nincs betöltve.', 2500); return; }
  const msgEl = e.target.closest('.msg'); if (!msgEl) return;
  const id = Number(msgEl.dataset.id), m = state.msgs.find(x => x.id === id);
  const rb = e.target.closest('[data-react]');
  if (rb && m && rb.closest('.reacts') && whoSuppress) { whoSuppress = false; return; }
  if (rb && m) {
    const emoji = rb.dataset.react, mine = (m.reactions || []).some(r => r.emoji === emoji && r.user_id === me.id);
    rb.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 250 });
    try { await api.react(id, emoji, mine); } catch (err) { toast(huError(err), 3000, 'err'); }
    return;
  }
  if (e.target.closest('[data-reply]') && m) { const p = m.profile || state.profiles.get(m.user_id); if (p?.username) reply.set({ id: m.id, user: p.username, content: m.content }); return; }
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
  ['/szavazas', 'szavazás indítása (/szavazas Kérdés? | A | B)'],
  ['/help', 'parancsok listája'], ['/me', 'cselekvés harmadik személyben'], ['/roll', 'kockadobás (pl. /roll 20)'],
  ['/flip', 'pénzfeldobás'], ['/kave', 'kávészünet'], ['/party', 'ünneplés'], ['/shrug', '¯\\_(ツ)_/¯'],
  ['/muszak', 'mennyi van hátra a műszakból'], ['/buzz', 'megböksz valakit (/buzz @név)'], ['/troll', 'troll bolt: coinért trollkodás (/troll @név)'], ['/tagok', 'mindenki profilja'], ['/profil', 'valaki profilja (/profil @név)'], ['/clear', 'nézet ürítése (csak nálad)'],
];
async function send(text) {
  const ch = state.channel;
  const [cmd, ...rest] = text.split(' '), arg = rest.join(' ').trim();
  const c = cmd.toLowerCase();
  if (c.startsWith('/')) {
    if (c === '/help') { sysMsg('**Parancsok:** ' + COMMANDS.map(([k, d]) => `\`${k}\` ${d}`).join(' · ') + '\nTipp: az alkatrész-azonosítókra (pl. U12) és munkaszámokra kattintani is lehet.'); return; }
    if (c === '/clear') { state.msgs = []; renderMsgs(); return; }
    if (c === '/muszak') { sysMsg(shiftLeft()); return; }
    if (c === '/admin') { openAdminPanel(); return; }
    if (c === '/tagok' || c === '/profil') { if (c === '/profil' && arg) { const u = arg.replace('@', '').toLowerCase(); const p = [...state.profiles.values()].find(x => x?.username?.toLowerCase() === u); if (p) { showCard(p.id, input); return; } } openMembers(); return; }
    if (c === '/troll') { const u = arg.replace('@', '').toLowerCase(); const p = u && [...state.profiles.values()].find(x => x?.username?.toLowerCase() === u); openTrollShop(p?.id); return; }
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
    else if (c === '/szavazas' || c === '/szavazás' || c === '/poll') {
      try { text = await createPoll(arg); } catch (err) { sysMsg(err.message || String(err)); return; }
    }
    else if (c === '/me') { if (!arg) return; text = '/me ' + arg; }
    else { sysMsg(`Ismeretlen parancs: \`${esc(c)}\`. Írd be: \`/help\``); return; }
  }
  if (isMuted()) { sysMsg(`🤐 Le vagy némítva eddig: **${new Date(me.muted_until).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}**. Addig csak olvasni tudsz.`); return; }
  if (!c.startsWith('/')) text = transformOutgoing(text);
  const out = reply.wrap(text, 2000);
  const before = state.msgs.length;
  $('.send').classList.remove('fly'); void $('.send').offsetWidth; $('.send').classList.add('fly');
  try {
    await api.send(ch, out);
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

// ---- képküldés (024_chat_images.sql): gomb, beillesztés (Ctrl+V), behúzás a chatre
function chatImage(file) {
  if (dm?.isOpen()) return dm.sendImage(file);
  if (isMuted()) { sysMsg(`🤐 Le vagy némítva eddig: **${new Date(me.muted_until).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}**. Addig csak olvasni tudsz.`); return; }
  const ch = state.channel;
  sendImageFlow(file, async c => {
    const im = parseImg(c), before = state.msgs.length;
    await api.send(ch, imgContent(im.url, im.caption ? transformOutgoing(im.caption) : ''));
    sleep(1500).then(() => { if (state.channel === ch && state.msgs.length === before) switchChannel(ch); });
  }, { caption: input.value.startsWith('/') ? '' : input.value, maxCaption: 1500, title: `Kép küldése · #${$('#chanName').textContent}`, onDone: () => { if (!input.value.startsWith('/')) { input.value = ''; autosize(); } } });
}
wireImageInput({ button: $('#attBtn'), paste: [input], drop: $('#chat'), onFile: chatImage });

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
      blinkTab();
      // @említésről a központi értesítés szól (025); ha nincs még beállítva, a régi jelzés marad
      if (!notes && !parseImg(m.content) && mentionsMe(m.content)) { chime([988, 1319]); toast(`💬 <b>${esc(m.profile ? dname(m.profile) : 'Valaki')}</b> megemlített a #${esc(m.channel_id)} csatornán.`, 4500); }
      else if (m.channel_id === state.channel && document.hidden) chime([660], .06);
      if (m.content.startsWith('🎉')) confetti(90);
      clearTyping(m.user_id);
    }
  },
  onDelete(id) { if (state.msgs.some(m => m.id === id)) removeMsg(id); },
  onReaction(r) {
    const m = state.msgs.find(x => x.id === r.message_id); if (!m) return;
    m.reactions = (m.reactions || []).filter(x => !(x.user_id === r.user_id && x.emoji === r.emoji));
    if (!r.removed) { m.reactions.push({ emoji: r.emoji, user_id: r.user_id }); profileOf(r.user_id); }
    const el = msgsEl.querySelector(`.msg[data-id="${m.id}"] .mb`);
    if (el) { el.querySelector('.reacts')?.remove(); el.insertAdjacentHTML('beforeend', groupReacts(m.reactions)); }
  },
});

let dm = null; // privát üzenetek panel (lent jön létre)
const typers = new Map();
function renderTyping() {
  const names = [...typers.values()].filter(t => t.channel === state.channel).map(t => t.display_name || t.username);
  $('#typing').innerHTML = names.length ? `${esc(names.join(', '))} ír <i></i><i></i><i></i>` : '';
}
function clearTyping(id) { const t = typers.get(id); if (t) { clearTimeout(t.timer); typers.delete(id); renderTyping(); } }
const room = api.room(me, {
  onPresence(list) {
    state.online = list.filter(Boolean);
    dm?.refreshStatus?.();
    const uniq = [...new Map(state.online.map(p => [p.id, p])).values()];
    const here = uniq.filter(p => p.where !== 'casino'), cas = uniq.filter(p => p.where === 'casino');
    $('#onlineTxt').textContent = `${uniq.length} online${cas.length ? ` · 🎰 ${cas.length}` : ''}`;
    $('#stack').innerHTML = uniq.slice(0, 4).map(p => avatarHtml(p, 'st-av').replace(/ data-uid="[^"]*"/, '')).join('');
    const row = (p, c) => `<li data-uid="${esc(p.id)}"${c ? ' class="cas"' : ''}><i class="dot"></i>${avatarHtml(p, 'av-s').replace(/ data-uid="[^"]*"/, '')}${nameHtml(p, dname(p))}${p.id === me.id ? ' (te)' : ''}<span>${esc(c ? (p.game || 'Lobbiban') : (p.role_label || ''))}</span></li>`;
    // a kaszinózók külön csoportban, arany ponttal
    $('#onlineList').innerHTML = here.map(p => row(p, false)).join('') + (cas.length ? `<li class="ol-sep">🎰 Kaszinózik</li>${cas.map(p => row(p, true)).join('')}` : '');
  },
  onTyping(t) {
    if (t.id === me.id) return;
    clearTyping(t.id);
    typers.set(t.id, { ...t, timer: setTimeout(() => clearTyping(t.id), 3500) });
    renderTyping();
  },
  onSignal(s) {
    if (s.type === 'profile' && s.id && s.id !== me.id) { refreshProfile(s.id); return; }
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
  onProfile: id => refreshProfile(id, true),
  onChannels() { loadChannels(); },
  onCleared(ch) { if (ch === state.channel) switchChannel(ch); },
});

$('#online').addEventListener('click', () => { const l = $('#onlineList'); l.hidden = !l.hidden; $('#online').setAttribute('aria-expanded', !l.hidden); });

// =====================================================================
//  PROFILOK: ki reagált, profilkártya, profil szerkesztése
// =====================================================================
async function profileOf(id) {
  if (!id) return null;
  if (state.profiles.has(id)) return state.profiles.get(id);
  const p = await api.profile(id).catch(() => null);
  if (p) state.profiles.set(id, p);
  return p;
}
async function refreshProfile(id, fromAdmin = false) {
  api.forget(id);
  if (id === me.id) {
    const fresh = await api.me().catch(() => null);
    if (fresh) {
      const oldRank = me.rank; Object.assign(me, fresh); paintUser();
      if (fromAdmin && fresh.rank !== oldRank) { toast(`🎖 Új beosztásod: <b>${esc(me.role_label)}</b>`, 4500); loadChannels(); }
    }
  }
  const p = id === me.id ? me : await api.profile(id).catch(() => null);
  if (p) { state.profiles.set(id, p); state.msgs.forEach(m => { if (m.user_id === id) m.profile = p; }); renderMsgs(true); }
}

// ---- ki reagált? (egérrel: rávisz; telefonon: hosszan nyomva) ----
const rwho = Object.assign(document.createElement('div'), { className: 'rwho', hidden: true });
document.body.append(rwho);
let whoTimer, whoSuppress = false, whoBtn = null;
function placeNear(el, box) {
  const r = el.getBoundingClientRect();
  box.style.left = '0px'; box.style.top = '0px'; box.hidden = false;
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
  box.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : Math.min(r.bottom + 8, innerHeight - h - 8)) + 'px';
}
async function showWho(btn, msgId = btn.closest('.msg')?.dataset.id) {
  if (!btn.isConnected) btn = msgsEl.querySelector(`.msg[data-id="${msgId}"] .reacts button[data-react="${btn.dataset.react}"]`);
  if (!btn) return;
  const m = state.msgs.find(x => x.id === Number(msgId)); if (!m) return;
  const emoji = btn.dataset.react;
  const ids = (m.reactions || []).filter(r => r.emoji === emoji).map(r => r.user_id);
  if (!ids.length) return;
  whoBtn = btn;
  const ps = await Promise.all(ids.map(profileOf));
  if (whoBtn !== btn) return;
  rwho.innerHTML = `<div class="rw-h"><span>${esc(emoji)}</span> ${ids.length} reakció</div><ul>${ps.map((p, i) => `<li data-uid="${esc(ids[i])}">${avatarHtml(p || { id: ids[i] }, 'av-s').replace(/ data-uid="[^"]*"/, '')}<span>${esc(dname(p))}${ids[i] === me.id ? ' <small>(te)</small>' : ''}</span></li>`).join('')}</ul>`;
  placeNear(btn, rwho);
}
function hideWho() { clearTimeout(whoTimer); whoBtn = null; rwho.hidden = true; }
msgsEl.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest('.reacts button'); if (!b || b === whoBtn) return;
  const mid = b.closest('.msg')?.dataset.id; clearTimeout(whoTimer); whoTimer = setTimeout(() => showWho(b, mid), 350);
});
msgsEl.addEventListener('pointerout', e => {
  if (e.pointerType !== 'mouse' || !e.target.closest('.reacts button') || e.relatedTarget?.closest?.('.reacts button') === whoBtn) return;
  if (!e.relatedTarget?.closest?.('.rwho')) hideWho();
});
rwho.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideWho(); });
msgsEl.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  const b = e.target.closest('.reacts button'); if (!b) return;
  whoSuppress = false; clearTimeout(whoTimer);
  const mid = b.closest('.msg')?.dataset.id;
  whoTimer = setTimeout(() => { whoSuppress = true; navigator.vibrate?.(15); showWho(b, mid); }, 450);
});
['pointerup', 'pointercancel', 'pointermove'].forEach(t => msgsEl.addEventListener(t, e => { if (e.pointerType !== 'mouse' && (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6)) clearTimeout(whoTimer); }));
msgsEl.addEventListener('contextmenu', e => { if (e.target.closest('.reacts button')) e.preventDefault(); });
msgsEl.addEventListener('scroll', () => { hideWho(); hideCard(); }, { passive: true });
rwho.addEventListener('click', e => { const li = e.target.closest('[data-uid]'); if (li) { e.stopPropagation(); const anchor = whoBtn || li; hideWho(); showCard(li.dataset.uid, anchor); } });
document.addEventListener('click', e => { if (!e.target.closest('.rwho') && !e.target.closest('.reacts')) hideWho(); });

// ---- profilkártya ----
const pcard = Object.assign(document.createElement('div'), { className: 'pcard', hidden: true });
document.body.append(pcard);
function hideCard() { unzoomCard(); pcard.hidden = true; }
document.addEventListener('click', e => { if (!e.target.closest('.pcard') && !e.target.closest('[data-uid]')) hideCard(); });
function cardHtml(p, { preview = false } = {}) {
  const banner = p.banner_color || p.color || '#2f855a';
  const since = p.created_at ? new Date(p.created_at).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const self = p.id === me.id;
  return `<div class="pc-banner${bannerCls(p)}" style="background:linear-gradient(135deg, ${esc(banner)}, ${esc(p.color || banner)})"></div>
${ownerCardHtml(p)}
    <div class="pc-body">
      ${avatarHtml({ ...p, id: null }, 'pc-av')}
      <div class="pc-name">${nameHtml(p, dname(p))}${badgeOf(p)}${p.rank >= 9 && !isOwner(p) ? ' <span title="Adminisztrátor">👑</span>' : ''}</div>
      <div class="pc-handle">@${esc(p.username)}</div>
      <div class="pc-tags">${p.role_label ? `<span class="badge" style="background:${esc(p.role_color)}">${esc(p.role_label)}</span>` : ''}${p.title ? `<span class="title-chip">${esc(p.title)}</span>` : ''}</div>
      ${p.status_emoji || p.status_text ? `<div class="pc-status">${esc(p.status_emoji || '💬')} ${esc(p.status_text || '')}</div>` : ''}
      ${p.bio ? `<div class="pc-sec"><h5>Bemutatkozás</h5><p>${esc(p.bio).replace(/\n/g, '<br>')}</p></div>` : ''}
      ${cardLevelHtml(p, self && !preview)}
      ${preview ? '' : `<div class="pc-stats" data-pst="${esc(p.id)}"></div>`}
      ${since ? `<div class="pc-sec"><h5>Apex tag</h5><p>${since} óta</p></div>` : ''}
      ${preview ? '' : `<div class="pc-act">${self
        ? '<button data-pc="edit">✏️ Profil szerkesztése</button><button data-pc="shop" title="Kozmetika bolt">✨</button>'
        : `<button data-pc="dm" title="Privát üzenet">💬 Üzenet</button><button data-pc="mention" title="Megemlítés">@</button><button data-pc="buzz" title="Megbökés">📳</button><button data-pc="pay" title="Coin küldése">🪙</button><button data-pc="troll" title="Trollkodás coinért">😈</button>`}</div>`}
    </div>`;
}
async function showCard(id, anchor) {
  hideWho();
  const p = id === me.id ? me : await profileOf(id);
  if (!p) return toast('Ez a felhasználó már nem létezik.', 2500, 'err');
  unzoomCard();
  pcard.innerHTML = cardHtml(p) + zoomBtnHtml();
  pcard.className = 'pcard' + cardTierCls(p); pcard.style.cssText = cardTierStyle(p);
  pcard.dataset.uid = id;
  pcard.querySelector('[data-pst]')?.append(profileStats(api, id, { onCompare: id === me.id ? null : uid => { hideCard(); openCompare({ api, me, target: uid, toast: (h, k) => toast(h, 3200, k || ''), skin: 'app', onProfile: showCard }); } }));
  cardExtras(pcard, id);   // köszi, csapat, gyűjtemény, achievementek, vendégkönyv (033)
  const r = anchor.getBoundingClientRect();
  pcard.hidden = false;
  const w = pcard.offsetWidth, h = pcard.offsetHeight;
  let left = r.right + 10; if (left + w > innerWidth - 8) left = Math.max(8, r.left - w - 10);
  if (innerWidth < 560) left = (innerWidth - w) / 2;
  pcard.style.left = left + 'px';
  pcard.style.top = Math.max(8, Math.min(r.top - 20, innerHeight - h - 8)) + 'px';
}
pcard.addEventListener('click', async e => {
  if (e.target.closest('[data-pcz]')) { e.stopPropagation(); zoomCard(pcard); return; }
  const a = e.target.closest('[data-pc]')?.dataset.pc; if (!a) return;
  const p = state.profiles.get(pcard.dataset.uid) || me;
  hideCard();
  if (a === 'edit') openProfileEditor();
  if (a === 'shop') openCosmShop();
  if (a === 'mention') { input.value = (input.value && !input.value.endsWith(' ') ? input.value + ' ' : input.value) + '@' + p.username + ' '; input.focus(); autosize(); }
  if (a === 'buzz') send('/buzz @' + p.username);
  if (a === 'dm') dm.open(p.id);
  if (a === 'troll') openTrollShop(p.id);
  if (a === 'pay') location.href = 'casino.html?pay=' + encodeURIComponent(p.id);
});
$('#onlineList').addEventListener('click', e => { const li = e.target.closest('[data-uid]'); if (li) { e.stopPropagation(); showCard(li.dataset.uid, li); } });

// ---- privát üzenetek (022_direct_messages.sql) ----
dm = mountDm({ api, me, host: $('#chat'), button: $('#dmBtn'), avatarHtml, nameHtml, dname, showCard, getOnline: () => state.online, toast, chime, onRead: link => notes?.readLink(link) });

// ---- központi értesítések (025): Apex chat, Kaszi chat, privát üzenetek, coin ----
var notes = mountNotifications({
  api, me, skin: 'app', host: $('.tb-right'), before: $('#user'),
  isViewing: link => {
    if (document.visibilityState !== 'visible') return false;
    if (link === 'ch:' + state.channel) return atBottom(msgsEl, 200);
    if (link?.startsWith('dm:')) return dm?.isViewing?.(link.slice(3));
    return false;
  },
  navigate: async link => {
    const [k, v] = (link || '').split(':');
    if (k === 'dm') { dm.open(v); return true; }
    if (k === 'gb') { openGuestbook(v); return true; }
    if (k === 'cm') { openHub('home'); return true; }
    if (k === 'ch' && state.channels.some(c => c.id === v)) { if (state.channel !== v) await switchChannel(v); $('#chat')?.classList.add('open'); return true; }
    return false;
  },
});
heartbeat(api, 'app');
// Közösségi tér (033): heti cél, hírfolyam, verseny, csapatok, aukció, szülinap, szavazás, bemutató
initCommunity({ api, me, skin: 'app', toast: (h, k) => toast(h, 4200, k || ''), showCard });
errorReporter(api, 'app');
// olvasatlan számok a szerverről (a csatorna-lista jelvényeihez)
api.rpc?.('chat_unread').then(u => { for (const [k, n] of Object.entries(u || {})) if (k !== state.channel) state.unread[k] = n; renderChanList(); }).catch(() => {});

// =====================================================================
//  TROLL BOLT: coinért trollkodás (adminnak ingyen)
// =====================================================================
async function openTrollShop(targetId = null) {
  umenu.hidden = true; hideCard();
  modal('<h2>😈 Troll bolt</h2><p class="lead">Betöltés…</p>');
  $('#modal .modal-box').classList.add('wide');
  let shop, users;
  try { [shop, users] = await Promise.all([api.troll.shop(), api.users()]); }
  catch (err) { modal(`<h2>😈 Troll bolt</h2><p class="lead">${esc(huError(err))}</p>`); return; }
  for (const u of users) if (!state.profiles.has(u.id)) state.profiles.set(u.id, u);
  const onIds = new Set(state.online.map(p => p.id));
  const others = users.filter(u => u.id !== me.id).sort((a, b) => onIds.has(b.id) - onIds.has(a.id) || dname(a).localeCompare(dname(b), 'hu'));
  let target = others.some(u => u.id === targetId) ? targetId : (others.find(u => onIds.has(u.id)) || others[0])?.id || null;
  const fxList = EFFECTS.filter(fx => shop.prices[fx.key]).sort((a, b) => shop.prices[a.key].price - shop.prices[b.key].price);
  const coin = n => Math.floor(n).toLocaleString('hu-HU');
  const shielded = id => shop.shields?.[id] && new Date(shop.shields[id]) > new Date();
  const left = id => Math.max(1, Math.ceil((new Date(shop.shields[id]) - Date.now()) / 60e3));
  const priceTag = k => shop.admin ? '<span class="free">ingyen</span>' : `🪙 ${coin(shop.prices[k].price)}`;

  const draw = () => {
    const t = users.find(u => u.id === target);
    $('#modalBody').innerHTML = `<h2>😈 Troll bolt</h2>
      <div class="ts-top">
        <div class="ts-bal">${shop.admin ? '👑 Admin vagy: nálad minden <b>ingyenes</b>.' : `Egyenleged: <b>🪙 ${coin(shop.balance)}</b> coin`}</div>
        <a class="ts-earn" href="casino.html">Coin szerzése a kaszinóban →</a>
      </div>
      <div class="ts-tgt">
        <label>🎯 Kit trollkodsz?
          <select id="tsTgt">${others.map(u => `<option value="${esc(u.id)}" ${u.id === target ? 'selected' : ''}>${onIds.has(u.id) ? '🟢 ' : ''}${esc(dname(u))}${u.display_name ? ` (@${esc(u.username)})` : ''}${shielded(u.id) ? ' 🛡️' : ''}</option>`).join('')}</select>
        </label>
        ${t ? `<div class="ts-who">${avatarHtml({ ...t, id: null }, 'av-s')}<span>${esc(dname(t))}</span>${shielded(t.id) && !shop.admin ? `<em>🛡️ Pajzs még ${left(t.id)} percig</em>` : !onIds.has(t.id) ? '<em class="off">Most nincs online. Az egyszeri trollokat csak akkor látja, ha épp fent van.</em>' : ''}</div>` : ''}
      </div>
      <div class="ts-grid">${fxList.map(fx => {
        const pr = shop.prices[fx.key], poor = !shop.admin && shop.balance < pr.price;
        return `<div class="ts-card ${poor ? 'poor' : ''}" data-k="${fx.key}">
          <div class="ts-ico">${fx.icon}</div><b>${esc(fx.name)}</b><p>${esc(fx.desc.replace(/ \d+ perc\.?$/, ''))}${pr.minutes ? ` <i>${pr.minutes} perc</i>` : ''}</p>
          ${fx.param?.options ? `<select data-p="${fx.param.name}">${fx.param.options.map(o => `<option>${o}</option>`).join('')}</select>` : ''}
          ${fx.param && !fx.param.options ? `<input data-p="${fx.param.name}" placeholder="${esc(fx.param.placeholder || '')}" maxlength="40">` : ''}
          <button class="ts-buy" ${poor ? 'disabled' : ''}>${priceTag(fx.key)}</button></div>`;
      }).join('')}</div>
      <h3 class="ts-h">🛡️ Magadnak</h3>
      <div class="ts-self">
        ${shop.prices.shield ? `<div class="ts-card self" data-k="shield"><div class="ts-ico">🛡️</div><b>Védőpajzs</b><p>${shop.prices.shield.minutes} percig senki nem trollkodhat téged (csak az admin).${shielded(me.id) ? ` <i>Most aktív még ${left(me.id)} percig, ez hozzáadódik.</i>` : ''}</p><button class="ts-buy" ${!shop.admin && shop.balance < shop.prices.shield.price ? 'disabled' : ''}>${priceTag('shield')}</button></div>` : ''}
        ${shop.prices.cleanse ? `<div class="ts-card self" data-k="cleanse"><div class="ts-ico">🧯</div><b>Tisztítás</b><p>Leveszi rólad az összes perces trollt (Comic Sans, UwU, kalóz…).</p><button class="ts-buy" ${!shop.admin && shop.balance < shop.prices.cleanse.price ? 'disabled' : ''}>${priceTag('cleanse')}</button></div>` : ''}
      </div>`;
    $('#tsTgt').onchange = e => { target = e.target.value; draw(); };
  };
  draw();

  let armed = null, armTimer;
  $('#modalBody').onclick = async e => {
    const btn = e.target.closest('.ts-buy'); if (!btn || btn.disabled) return;
    const card = btn.closest('.ts-card'), kind = card.dataset.k;
    const self = kind === 'shield' || kind === 'cleanse';
    if (!self && !target) return toast('Válassz célpontot.', 2500, 'err');
    // két lépés: első koppintás = „Biztos?”, második = vásárlás
    if (armed !== btn) {
      if (armed) armed.innerHTML = armed.dataset.label;
      btn.dataset.label = btn.innerHTML; btn.innerHTML = 'Megveszem! ✔'; btn.classList.add('armed'); armed = btn;
      clearTimeout(armTimer); armTimer = setTimeout(() => { if (armed === btn) { btn.innerHTML = btn.dataset.label; btn.classList.remove('armed'); armed = null; } }, 3000);
      return;
    }
    armed = null; clearTimeout(armTimer);
    const payload = {};
    card.querySelectorAll('[data-p]').forEach(el => payload[el.dataset.p] = el.value.trim());
    btn.disabled = true; btn.innerHTML = '…';
    try {
      const r = await api.troll.buy(kind, self ? null : target, payload);
      shop.balance = r.balance;
      if (r.shield_until) shop.shields = { ...shop.shields, [me.id]: r.shield_until };
      $('#czBal').textContent = coin(r.balance);
      const fx = EFFECTS.find(f => f.key === kind), t = users.find(u => u.id === target);
      const label = kind === 'shield' ? '🛡️ Védőpajzs bekapcsolva.' : kind === 'cleanse' ? '🧯 Megtisztultál. Minden perces troll lekerült rólad.' : `${fx.icon} <b>${esc(fx.name)}</b> elküldve neki: <b>${esc(dname(t))}</b>`;
      toast(label + (r.price ? ` (−${coin(r.price)} coin)` : ''), 3500); chime([523, 659, 784]);
      draw();
    } catch (err) { toast(huError(err), 4000, 'err'); draw(); }
  };
}

// ---- tagok: mindenki profilja egy helyen ----
async function openMembers() {
  umenu.hidden = true; hideCard();
  modal('<h2>👥 Tagok</h2><p class="lead">Betöltés…</p>');
  $('#modal .modal-box').classList.add('wide');
  let users;
  try { users = await api.users(); } catch (err) { modal(`<h2>👥 Tagok</h2><p class="lead">${esc(huError(err))}</p>`); return; }
  for (const u of users) state.profiles.set(u.id, u.id === me.id ? me : u);
  const onIds = new Set(state.online.map(p => p.id));
  const list = users.map(u => u.id === me.id ? me : u)
    .sort((a, b) => onIds.has(b.id) - onIds.has(a.id) || (b.rank || 0) - (a.rank || 0) || dname(a).localeCompare(dname(b), 'hu'));
  const row = u => `<button class="mb-card" data-mid="${esc(u.id)}" style="--bn:${esc(u.banner_color || u.color || '#2f855a')}">
      <span class="mb-av">${avatarHtml({ ...u, id: null }, 'av-m')}${onIds.has(u.id) ? '<i class="on" title="Online"></i>' : ''}</span>
      <span class="mb-txt"><b>${nameHtml(u, dname(u))}${badgeOf(u)}${u.rank >= 9 ? ' 👑' : ''}${u.id === me.id ? ' <small>(te)</small>' : ''}</b>
        <small>@${esc(u.username)} · <span style="color:${esc(u.role_color)}">${esc(u.role_label || '')}</span></small>
        ${u.status_emoji || u.status_text ? `<span class="mb-st">${esc(u.status_emoji || '💬')} ${esc(u.status_text || '')}</span>` : ''}
        ${u.bio ? `<span class="mb-bio">${esc(u.bio)}</span>` : ''}</span></button>`;
  $('#modalBody').innerHTML = `<h2>👥 Tagok</h2><p class="lead">${list.length} tag, ebből ${list.filter(u => onIds.has(u.id)).length} online. Koppints valakire a teljes profiljáért.</p>
    <input class="mb-q" id="mbQ" placeholder="Keresés név, @felhasználónév vagy beosztás szerint…" autocomplete="off">
    <div class="mb-grid" id="mbGrid">${list.map(row).join('')}</div>`;
  $('#mbQ').oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    $('#mbGrid').innerHTML = list.filter(u => !q || [dname(u), u.username, u.role_label, u.title, u.status_text].some(x => x?.toLowerCase().includes(q))).map(row).join('') || '<p class="lead">Nincs találat.</p>';
  };
  $('#mbGrid').onclick = e => {
    const c = e.target.closest('[data-mid]'); if (!c) return;
    e.stopPropagation(); showCard(c.dataset.mid, c);
  };
}

// ---- kozmetika bolt (011_cosmetics.sql) ----
function openCosmShop(slot) {
  umenu.hidden = true; hideCard();
  openShop({ api, me, modal, toast, chime, avatarHtml, cardHtml, huError, onChange: async eq => {
    for (const [k, v] of Object.entries(eq)) me['cx_' + k] = v || null;
    paintUser(); await refreshProfile(me.id);
    room?.retrack?.(); room?.signal({ type: 'profile', id: me.id });
  } }, slot);
}
// ---- Boltok: minden bolt egy helyen ----
function openShops() {
  umenu.hidden = true; hideCard();
  modal(`<h2>🛍️ Boltok</h2><p class="lead">Minden bolt egy helyen. Coinból vásárolhatsz.</p>
    <div class="shop-hub">
      <button class="sh-card" data-shop="cosm"><i>✨</i><b>Profil-kiegészítők</b><span>Animált név, keret, háttér, jelvény, buborék</span></button>
      <button class="sh-card" data-shop="av3d"><i>🧍</i><b>3D avatar bolt</b><span>Ruhák, kalapok, kiegészítők a 3D figurádra</span></button>
      <button class="sh-card" data-shop="troll"><i>😈</i><b>Troll bolt</b><span>Coinért trollkodás, védőpajzs, tisztítás</span></button>
    </div>`);
  $('#modalBody .shop-hub').onclick = e => {
    const k = e.target.closest('[data-shop]')?.dataset.shop;
    if (k === 'cosm') openCosmShop();
    if (k === 'av3d') location.href = 'avatar.html';
    if (k === 'troll') openTrollShop();
  };
}
if (new URLSearchParams(location.search).has('shop')) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => openCosmShop(), 300); }

// ---- profil szerkesztése ----
const STATUS_PICKS = [['☕', 'Kávészünet'], ['🔧', 'Javítok valamit'], ['🍔', 'Ebédelek'], ['🎧', 'Fókuszban'], ['🚬', 'Cigiszünet'], ['😴', 'Fáradt vagyok'], ['🏠', 'Szabadnapos'], ['🔥', 'Tűzoltás']];
const BANNERS = ['#2f855a', '#2b6cb0', '#6b46c1', '#be185d', '#c53030', '#b7791f', '#0f766e', '#1a202c', '#e3a15e', '#16c7d6'];

function openProfileEditor() {
  umenu.hidden = true; hideCard();
  const draft = {
    display_name: me.display_name || '', bio: me.bio || '', status_emoji: me.status_emoji || '', status_text: me.status_text || '',
    color: me.color || '#2f855a', banner_color: me.banner_color || '', avatar_url: me.avatar_url || null,
  };
  let newAvatar = null, previewUrl = null;
  const view = () => ({ ...me, ...draft, display_name: draft.display_name.trim() || null, avatar_url: previewUrl || draft.avatar_url });
  modal(`<h2>Profilom</h2><p class="lead">Ezt látják rólad a többiek a chatben. Belépni továbbra is a felhasználóneveddel (<b>@${esc(me.username)}</b>) tudsz.</p>
    <div class="pe">
      <form class="pe-form" id="peForm" autocomplete="off">
        <div class="pe-av-row">
          <div id="peAv"></div>
          <div class="pe-av-btns">
            <label class="pe-btn">📷 Kép feltöltése<input type="file" id="peFile" accept="image/*" hidden></label>
            <button type="button" class="pe-btn ghost" id="peRecrop" hidden>✂️ Újravágás</button>
            <button type="button" class="pe-btn ghost" id="peNoAv">Kép eltávolítása</button>
            <small>Kiválasztás után körbevághatod.</small>
            <button type="button" class="pe-btn ghost" id="peShop">✨ Animált név, keret, háttér…</button>
          </div>
        </div>
        <label class="pe-f"><span class="pe-l">Megjelenített név <small><span id="peDnN">0</span>/32</small></span>
          <input name="display_name" maxlength="32" placeholder="${esc(me.username)}" value="${esc(draft.display_name)}"></label>
        <div class="pe-f">Státusz
          <div class="pe-status"><input name="status_emoji" maxlength="8" placeholder="💬" value="${esc(draft.status_emoji)}" class="pe-emo"><input name="status_text" maxlength="60" placeholder="Mit csinálsz most?" value="${esc(draft.status_text)}"><button type="button" class="pe-x" id="peStX" title="Státusz törlése">✕</button></div>
          <div class="pe-picks">${STATUS_PICKS.map(([e, t]) => `<button type="button" data-st="${e}|${esc(t)}" title="${esc(t)}">${e}</button>`).join('')}</div>
        </div>
        <label class="pe-f"><span class="pe-l">Bemutatkozás <small><span id="peBioN">0</span>/160</small></span>
          <textarea name="bio" maxlength="160" rows="3" placeholder="Pár szó magadról: melyik soron vagy, mit szeretsz csinálni…">${esc(draft.bio)}</textarea></label>
        <div class="pe-colors">
          <label class="pe-f">Saját szín <input type="color" name="color" value="${esc(draft.color)}"></label>
          <div class="pe-f">Kártya színe
            <div class="pe-sw">${BANNERS.map(c => `<button type="button" data-bn="${c}" style="background:${c}" class="${draft.banner_color === c ? 'on' : ''}"></button>`).join('')}<button type="button" data-bn="" class="auto ${draft.banner_color ? '' : 'on'}" title="Ugyanaz, mint a saját szín">A</button></div>
          </div>
        </div>
        <div class="pe-foot"><span id="peMsg"></span><button type="submit" class="pe-save">Mentés</button></div>
      </form>
      <div class="pe-prev"><small>Előnézet</small><div class="pcard static" id="pePrev"></div></div>
    </div>`);
  $('#modal .modal-box').classList.add('wide');
  const f = $('#peForm');
  const paint = () => {
    $('#peAv').innerHTML = avatarHtml({ ...view(), id: null }, 'pe-av');
    $('#pePrev').innerHTML = cardHtml(view(), { preview: true });
    $('#pePrev').className = 'pcard static' + cardTierCls(view()); $('#pePrev').style.cssText = cardTierStyle(view());
    $('#peDnN').textContent = draft.display_name.length;
    $('#peBioN').textContent = draft.bio.length;
    $('#peNoAv').hidden = !(previewUrl || draft.avatar_url);
    f.querySelectorAll('[data-bn]').forEach(b => b.classList.toggle('on', b.dataset.bn === draft.banner_color));
  };
  paint();
  f.addEventListener('input', e => { if (e.target.name && e.target.name in draft) { draft[e.target.name] = e.target.value; paint(); } });
  f.addEventListener('click', e => {
    const st = e.target.closest('[data-st]');
    if (st) { [draft.status_emoji, draft.status_text] = st.dataset.st.split('|'); f.status_emoji.value = draft.status_emoji; f.status_text.value = draft.status_text; paint(); }
    const bn = e.target.closest('[data-bn]'); if (bn) { draft.banner_color = bn.dataset.bn; paint(); }
  });
  $('#peShop').onclick = () => openCosmShop();
  $('#peStX').onclick = () => { draft.status_emoji = draft.status_text = ''; f.status_emoji.value = f.status_text.value = ''; paint(); };
  let lastFile = null;
  const cropFrom = async file => {
    try {
      const b = await cropImage(file, { theme: 'apex' }); if (!b) return;
      lastFile = file; newAvatar = b; $('#peRecrop').hidden = false;
      if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(newAvatar); paint();
      $('#peAv').animate([{ transform: 'scale(.6) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
    } catch (err) { toast(huError(err), 3500, 'err'); }
  };
  $('#peFile').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (file) cropFrom(file); };
  $('#peRecrop').onclick = () => lastFile && cropFrom(lastFile);
  $('#peNoAv').onclick = () => { newAvatar = null; previewUrl = null; lastFile = null; $('#peRecrop').hidden = true; draft.avatar_url = null; $('#peFile').value = ''; paint(); };
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('.pe-save'), msg = $('#peMsg');
    btn.disabled = true; msg.textContent = 'Mentés…';
    try {
      const fields = {
        display_name: draft.display_name.trim() || null, bio: draft.bio.trim() || null,
        status_emoji: draft.status_emoji.trim() || null, status_text: draft.status_text.trim() || null,
        color: draft.color, banner_color: draft.banner_color || null, avatar_url: draft.avatar_url,
      };
      if (newAvatar) { msg.textContent = 'Kép feltöltése…'; fields.avatar_url = await api.uploadAvatar(newAvatar); }
      else if (!draft.avatar_url && me.avatar_url) await api.removeAvatar();
      await api.updateMe(fields);
      await refreshProfile(me.id);
      room?.retrack?.(); room?.signal({ type: 'profile', id: me.id });
      $('#modal').hidden = true;
      toast('Profil elmentve. ✨'); chime([523, 784]);
    } catch (err) { msg.textContent = huError(err); btn.disabled = false; }
  });
}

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
//  MODÁLOK
// =====================================================================
function modal(html) {
  $('#modal .modal-box')?.classList.remove('wide', 'shop-wide');
  $('#modalBody').innerHTML = html; $('#modal').hidden = false;
  $('#modal .modal-x').focus();
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('.modal-x')) $('#modal').hidden = true; });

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
// Az udvar (2D/3D többjátékos játék) külön oldalra költözött: game.richardatkari.hu
const GAME_URL = 'https://game.richardatkari.hu/';
function launchLobby(mode = '2d') {
  $('#modal').hidden = true; umenu.hidden = true;
  unlock(mode === '3d' ? 'yard3d' : 'yard');
  const url = GAME_URL + '#' + mode, w = window.open(url, '_blank');
  if (w) w.opener = null;
  else toast(`🏭 Az udvar új helyre költözött: <a href="${url}" target="_blank" rel="noopener" style="color:inherit;font-weight:600">game.richardatkari.hu</a>`, 7000);
}
function launchLobby3d() { launchLobby('3d'); }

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
  udvar: () => launchLobby(),
  apex3d: () => launchLobby3d(),
  aoi: () => open3d(),
  nightshift: () => { toggleNight(); unlock('night'); toast(document.body.classList.contains('night') ? '🌙 Éjszakás műszak mód' : '☀️ Nappali mód'); },
});

addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) {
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
// értesítésből érkezve: ?dm=<id> / ?ch=<csatorna> / ?mini / ?compare
{
  const qs = new URLSearchParams(location.search);
  if (qs.get('ch') && state.channels.some(c => c.id === qs.get('ch'))) await switchChannel(qs.get('ch'));
  if (qs.get('dm')) setTimeout(() => dm.open(qs.get('dm')), 200);
  if (qs.has('cm')) setTimeout(() => openHub(qs.get('cm') || 'home'), 300);
  if (qs.get('gb')) setTimeout(() => openGuestbook(qs.get('gb')), 300);
  if (qs.has('compare')) setTimeout(() => openCompare({ api, me, toast: (h, k) => toast(h, 3200, k || ''), skin: 'app', target: qs.get('compare') || null, onProfile: showCard }), 300);
  if (['ch', 'dm', 'mini', 'compare', 'cm', 'gb'].some(k => qs.has(k))) history.replaceState(null, '', location.pathname + location.hash);
}
consoleHello();
const hr = new Date().getHours();
const night = hr >= 22 || hr < 5;
const greet = night ? 'Jó éjt' : hr < 10 ? 'Jó reggelt' : hr < 18 ? 'Szia' : 'Jó estét';
setTimeout(() => toast(`${greet}, <b>${esc(me.username)}</b>! ${night ? 'Jó éjszakás műszakot. 🌙' : 'Jó munkát ma.'}`, 3800), 700);
