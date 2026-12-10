// =====================================================================
//  Kaszinó — coin utalás és ingyen pörgetések (010_pay_freespin.sql)
// =====================================================================
import { api } from '../backend.js';
import { $, call, setBalance, balance, toast, sfx, coinBurst, fmt, esc, reduce, ease, sleep } from './core.js';

// ---------------------------------------------------------------- felhasználók (név + szín az utalásokhoz)
let usersP = null;
export const users = () => (usersP ??= api.users().catch(() => []));
const userName = (list, id, fallback) => list.find(u => u.id === id)?.username || fallback || 'ismeretlen';
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? 'most' : s < 3600 ? `${Math.floor(s / 60)} perce` : s < 86400 ? `${Math.floor(s / 3600)} órája` : new Date(iso).toLocaleDateString('hu-HU'); };
const short = n => !n ? 'Semmi' : n >= 1e6 ? (n / 1e6).toLocaleString('hu-HU', { maximumFractionDigits: 1 }) + 'M' : n >= 1e3 ? (n / 1e3).toLocaleString('hu-HU', { maximumFractionDigits: 1 }) + 'K' : String(n);

function modal(label, html) {
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', label);
  m.innerHTML = html; document.body.append(m);
  const close = () => { m.remove(); removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape' && !m.dataset.busy) close(); };
  addEventListener('keydown', onKey);
  m.addEventListener('click', e => { if ((e.target === m || e.target.closest('.x')) && !m.dataset.busy) close(); });
  return { m, close };
}

// =====================================================================
//  UTALÁS
// =====================================================================
export async function payModal({ me, to = null, onDone } = {}) {
  const list = (await users()).filter(u => u.id !== me.id);
  let sel = list.find(u => u.id === to) || null, confirm = false;
  const { m, close } = modal('Coin küldése', `<div class="modal-box pay">
    <button class="x" type="button" aria-label="Bezárás">×</button>
    <h2>Coin küldése</h2>
    <p>A coin azonnal átkerül a másik egyenlegére. Ezt nem lehet visszavonni.</p>
    <div class="field"><label for="payQ">Kinek?</label>
      <input id="payQ" class="txt-in" type="search" placeholder="Keresés név alapján…" autocomplete="off">
      <div class="who" id="payWho" role="listbox" aria-label="Címzett"></div></div>
    <div class="field"><label for="payAmt">Mennyit?</label>
      <div class="bet pay-amt"><input id="payAmt" type="number" min="1" step="1" inputmode="numeric" value="100">
        <button type="button" class="mini" data-a="1000">1K</button><button type="button" class="mini" data-a="10000">10K</button><button type="button" class="mini" data-a="max">Max</button></div>
      <small class="pay-bal">Egyenleged: <b>${fmt(balance())}</b></small></div>
    <div class="field"><label for="payNote">Üzenet (nem kötelező)</label>
      <input id="payNote" class="txt-in" type="text" maxlength="80" placeholder="pl. a tegnapi kávéért ☕"></div>
    <button class="go" type="button" id="paySend">Küldés</button></div>`);
  const who = $('#payWho', m), q = $('#payQ', m), amt = $('#payAmt', m), btn = $('#paySend', m);
  const amount = () => Math.max(0, Math.floor(Number(amt.value) || 0));
  const label = () => {
    confirm = false; btn.classList.remove('danger');
    btn.textContent = sel ? `Küldés: ${fmt(amount())} coin → ${sel.username}` : 'Válassz címzettet';
    btn.disabled = !sel || amount() < 1 || amount() > balance();
    if (sel && amount() > balance()) btn.textContent = 'Nincs ennyi coinod';
  };
  const draw = () => {
    const f = q.value.trim().toLowerCase();
    const rows = list.filter(u => !f || u.username.toLowerCase().includes(f) || (u.display_name || '').toLowerCase().includes(f));
    who.innerHTML = rows.length ? rows.map(u => `<button type="button" role="option" data-id="${u.id}" aria-selected="${sel?.id === u.id}">
      <i style="background:${esc(u.color || '#5bf0e0')}"></i><span>${esc(u.display_name || u.username)}</span><small>@${esc(u.username)}</small></button>`).join('')
      : '<p class="empty">Nincs ilyen nevű tag.</p>';
  };
  who.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; sel = list.find(u => u.id === b.dataset.id); sfx.tick(); draw(); label(); });
  q.addEventListener('input', draw);
  amt.addEventListener('input', label);
  m.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { amt.value = b.dataset.a === 'max' ? balance() : b.dataset.a; sfx.tick(); label(); }));
  btn.addEventListener('click', async () => {
    if (!confirm) { confirm = true; btn.classList.add('danger'); btn.textContent = `Biztos? ${fmt(amount())} coin → ${sel.username}`; return; }
    btn.disabled = true; m.dataset.busy = 1;
    try {
      const r = await call('casino_pay', { p_to: sel.id, p_amount: amount(), p_note: $('#payNote', m).value || null });
      sfx.win(); setBalance(r.balance);
      toast(`<b>${fmt(r.amount)} coin</b> elküldve neki: <b>${esc(sel.username)}</b>.`);
      delete m.dataset.busy; close(); onDone?.();
    } catch { delete m.dataset.busy; label(); }
  });
  draw(); label();
  (sel ? amt : q).focus();
}

export async function transfersCard(host, { me, onPay }) {
  host.innerHTML = `<h2>Utalások <button class="mini pay-new" type="button">Coin küldése</button></h2><ul class="hist tr" id="trList"><li class="empty">Betöltés…</li></ul>`;
  host.querySelector('.pay-new').addEventListener('click', onPay);
  try {
    const [rows, list] = await Promise.all([call('casino_transfers_list'), users()]);
    const ul = host.querySelector('#trList'); if (!ul) return;
    ul.innerHTML = rows.length ? rows.map(t => `<li title="${esc(t.note || '')}">
      <span>${t.dir === 'out' ? '→' : '←'} ${esc(userName(list, t.other_id, t.other_name))}${t.note ? ` <small>„${esc(t.note)}”</small>` : ''}</span>
      <span class="d ${t.dir === 'in' ? 'plus' : 'minus'}">${t.dir === 'in' ? '+' : '−'}${fmt(t.amount)}</span><time>${ago(t.created_at)}</time></li>`).join('')
      : '<li class="empty">Még nem küldtél és nem kaptál coint.</li>';
  } catch {}
}

// új bejövő utalások jelzése
export async function checkInbox() {
  try {
    const [rows, list] = await Promise.all([api.casino('casino_inbox'), users()]);
    for (const t of rows || []) {
      toast(`🪙 <b>${esc(userName(list, t.from_id, t.from_name))}</b> küldött neked <b>${fmt(t.amount)} coint</b>${t.note ? `: „${esc(t.note)}”` : '.'}`, '', 5200);
      sfx.win();
    }
  } catch {}
}

// =====================================================================
//  INGYEN PÖRGETÉS
// =====================================================================
export const FS_INFO = {
  hourly: { title: 'Óránkénti', sub: 'Minden órában egyszer' },
  daily: { title: 'Napi', sub: '24 óránként egyszer' },
  weekly: { title: 'Heti „Vagyonkerék”', sub: '7 naponta egyszer' },
  broke: { title: 'Csődkerék', sub: 'Ha elfogyott minden pénzed · 15 percenként' },
};
const SLICE = ['#ff4fa3', '#ffc93c', '#3ef0c8', '#7c5cff', '#ff8a3d', '#4fc3ff', '#ff5b6e', '#b6f24a', '#c77dff'];
const left = iso => {
  const s = Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60;
  return d ? `${d} nap ${h} óra` : h ? `${h}:${String(mi).padStart(2, '0')}:${String(se).padStart(2, '0')}` : `${mi}:${String(se).padStart(2, '0')}`;
};

function wheelSvg(values, weights) {
  const tot = weights.reduce((a, b) => a + b, 0); let a = -Math.PI / 2;
  return `<svg viewBox="-60 -60 120 120" aria-hidden="true">${values.map((_, i) => {
    const b = a + weights[i] / tot * Math.PI * 2, R = 56, p = `M0 0L${Math.cos(a) * R} ${Math.sin(a) * R}A${R} ${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${Math.cos(b) * R} ${Math.sin(b) * R}Z`;
    a = b; return `<path d="${p}" fill="${SLICE[i % SLICE.length]}"/>`;
  }).join('')}<circle r="12" fill="#140f33" stroke="#ffffff" stroke-width="3"/></svg>`;
}

export function freespinSection(host, fs, { onSpin }) {
  host.innerHTML = `<h2 class="sec-h">Ingyen pörgetések <small>Ha elfogy a coin, Szeszták bácsi mindig dob egy kicsit.</small></h2>
    <div class="fs-row">${Object.entries(FS_INFO).map(([k, info]) => {
      const s = fs?.[k]; if (!s || (k === 'broke' && !s.eligible)) return '';
      return `<button class="fs-card ${s.ready ? 'ready' : ''} ${k === 'broke' ? 'broke' : ''}" type="button" data-fs="${k}" ${s.ready ? '' : 'disabled'}>
        <span class="fs-wheel">${wheelSvg(s.values, s.weights)}</span>
        <span class="fs-txt"><b>${info.title}</b><span>${info.sub}</span><span class="fs-top">Fődíj: <b>${fmt(s.values.at(-1))}</b></span>
        <span class="fs-st" ${s.ready ? '' : `data-cd="${s.next}"`}>${s.ready ? 'Pörgess most!' : 'Újra: ' + left(s.next)}</span></span></button>`;
    }).join('')}</div>`;
  host.querySelectorAll('[data-fs]').forEach(b => b.addEventListener('click', () => { sfx.tick(); onSpin(b.dataset.fs); }));
}

// visszaszámlálók frissítése (másodpercenként)
let cdTimer = 0;
export function startCountdowns(onReady) {
  clearInterval(cdTimer);
  cdTimer = setInterval(() => {
    document.querySelectorAll('[data-cd]').forEach(el => {
      if (new Date(el.dataset.cd) <= Date.now()) { clearInterval(cdTimer); onReady(); return; }
      el.textContent = 'Újra: ' + left(el.dataset.cd);
    });
  }, 1000);
}

export function freespinModal(kind, fs, { onDone }) {
  const s = fs[kind], info = FS_INFO[kind];
  const { m, close } = modal(`${info.title} ingyen pörgetés`, `<div class="modal-box fs-box">
    <button class="x" type="button" aria-label="Bezárás">×</button>
    <h2>${info.title} ingyen pörgetés</h2>
    <p>${kind === 'broke' ? 'Szeszták bácsi megszánt. Nem sok, és lehet, hogy semmi sem jön ki, de hátha.' : 'A nagyobb szelet gyakoribb.'} Fődíj: <b>${fmt(s.values.at(-1))} coin</b>.</p>
    <div class="fs-big"><canvas width="640" height="640"></canvas><span class="fs-ptr" aria-hidden="true"></span></div>
    <div class="amt fs-amt" aria-live="polite">&nbsp;</div>
    <button class="go" type="button">Pörgetés</button></div>`);
  const cvs = $('canvas', m), g = cvs.getContext('2d'), go = $('.go', m), out = $('.fs-amt', m);
  const tot = s.weights.reduce((a, b) => a + b, 0), starts = []; let acc = 0;
  for (const w of s.weights) { starts.push(acc / tot * Math.PI * 2); acc += w; }
  starts.push(Math.PI * 2);
  let rot = 0, done = false;

  function draw() {
    const R = 300; g.setTransform(1, 0, 0, 1, 320, 320); g.clearRect(-320, -320, 640, 640);
    g.save(); g.rotate(rot);
    s.values.forEach((v, i) => {
      const a = starts[i] - Math.PI / 2, b = starts[i + 1] - Math.PI / 2;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, b); g.closePath();
      g.fillStyle = SLICE[i % SLICE.length]; g.fill();
      g.strokeStyle = 'rgba(4,20,15,.55)'; g.lineWidth = 3; g.stroke();
      const mid = (a + b) / 2, span = b - a;
      g.save(); g.rotate(mid); g.translate(R * .64, 0);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${Math.max(14, Math.min(40, span * R * .55))}px "Chakra Petch", sans-serif`;
      g.fillText(short(v), 0, 0); g.restore();
    });
    g.restore();
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.strokeStyle = '#e3a15e'; g.lineWidth = 10; g.stroke();
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R, 5, 0, 7); g.fillStyle = i % 2 ? '#ffe2b4' : '#a8672b'; g.fill(); }
    g.beginPath(); g.arc(0, 0, 54, 0, Math.PI * 2); g.fillStyle = '#061d16'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#e3a15e'; g.stroke();
    g.fillStyle = '#e3a15e'; g.font = '700 30px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', 0, 2);
  }
  draw();

  // melyik szelet van a mutató (felül) alatt
  const sliceAt = r => { const t = (((-r) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return starts.findIndex((a, i) => t >= a && t < starts[i + 1]); };

  go.addEventListener('click', async () => {
    if (done) { close(); return; }
    go.disabled = true; m.dataset.busy = 1;
    let res;
    try { res = await call('casino_freespin', { p_kind: kind }); }
    catch { delete m.dataset.busy; close(); onDone?.(); return; }
    // cél: a nyertes szelet egy véletlen pontja, a széleitől távol
    const a0 = starts[res.index], a1 = starts[res.index + 1], pad = (a1 - a0) * .15;
    const target = a0 + pad + Math.random() * (a1 - a0 - pad * 2);
    const from = rot, turns = reduce ? 0 : 6;
    const end = from + turns * Math.PI * 2 + (((-target - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dur = reduce ? 10 : 5200, t0 = performance.now();
    let last = sliceAt(from);
    sfx.whoosh();
    await new Promise(ok => {
      const step = now => {
        const k = Math.min(1, (now - t0) / dur);
        rot = from + (end - from) * ease.outQuint(k); draw();
        const cur = sliceAt(rot); if (cur !== last) { last = cur; sfx.tick(1 + cur * .05); }
        if (k < 1) requestAnimationFrame(step); else ok();
      };
      requestAnimationFrame(step);
    });
    out.textContent = res.amount ? `+${fmt(res.amount)} coin` : 'Semmi… 😬';
    out.classList.add('show');
    if (!res.amount) sfx.lose(); else if (res.index >= s.values.length - 2) sfx.big(); else sfx.win();
    coinBurst(out, res.amount);
    await sleep(600); setBalance(res.balance);
    toast(res.amount ? `<b>+${fmt(res.amount)} coin</b> — ${info.title.toLowerCase()} ingyen pörgetés.` : 'Most nem jött össze. 15 perc múlva újra próbálhatod a Csődkereket.');
    done = true; delete m.dataset.busy; go.disabled = false; go.textContent = 'Szuper!';
    onDone?.(res);
  });
  go.focus();
}
