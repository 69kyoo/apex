// =====================================================================
//  CASE BATTLE + LÁDÁK
//  • Ládák: 5 árkategória (Mézeskalács → Északi fény). Nyitáskor CS-szerű
//    vízszintes szalag pörög, és a szerver által sorsolt tárgyon áll meg.
//  • Case Battle: összeállítod a köröket (minden kör egy láda), kiválasztod,
//    hányan játszotok (2–4). Belépő = a ládák ára összesen = átlagár × körök.
//    Mindenki ugyanazokat a ládákat nyitja; aki összesen a legtöbbet nyitja,
//    az MINDENT visz. A szabad helyekre Mikulás-botokat hívhatsz.
//  A sorsolás a szerveren történik (032_weapons_cases_battle_coinflip.sql);
//  a kliens az indulási időponthoz igazítva játssza le a köröket, így
//  mindenki ugyanabban a pillanatban látja ugyanazt.
// =====================================================================
import { api } from '../../backend.js';
import { toast, sfx, fmt, esc, sleep, reduce, setBalance, coinBurst } from '../core.js';
import { ITEMS as META, RARITY_COLOR } from '../../avatar3d/catalog.js';
import { CASES } from '../../avatar3d/arsenal.js';

const RAR = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás', mythic: 'Mitikus' };
const icon = it => META[it.item]?.icon || '🎁';
const ROUND_MS = reduce ? 1400 : 4200, LEAD_MS = 1600, SPIN_MS = reduce ? 600 : 3300;
let cssOk = false;
function css() { if (cssOk) return; cssOk = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/battle.css?v=1'; document.head.append(l); }
async function rpc(fn, args) {
  try { return await api.rpc(fn, args); }
  catch (e) { if (!e.cancelled) { toast(esc(e.message || 'Hiba történt'), 'err'); sfx.err(); } throw e; }
}
const uuid = () => crypto.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));

// ládarajz (SVG): színes doboz masnival, az ikon a tetején
function caseArt(c, size = 92) {
  return `<svg class="bt-case-art" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <defs><linearGradient id="g${c.id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${c.color}"/><stop offset="1" stop-color="#1a0f2e"/></linearGradient></defs>
    <ellipse cx="50" cy="90" rx="34" ry="5" fill="rgba(0,0,0,.35)"/>
    <rect x="16" y="40" width="68" height="48" rx="8" fill="url(#g${c.id})" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/>
    <rect x="12" y="30" width="76" height="16" rx="6" fill="${c.color}" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
    <rect x="45" y="30" width="10" height="58" fill="#ffe27a" opacity=".9"/>
    <path d="M50 30 C38 14 26 22 38 30 M50 30 C62 14 74 22 62 30" stroke="#ffe27a" stroke-width="5" fill="none" stroke-linecap="round"/>
    <text x="50" y="74" text-anchor="middle" font-size="22">${c.icon}</text></svg>`;
}
const itemCard = (it, cls = '') => `<div class="bt-it ${cls}" style="--rc:${RARITY_COLOR[it.rarity] || '#999'}"><span>${icon(it)}</span><small>${esc(it.name)}</small><em>${fmt(it.value)}</em></div>`;

export function mount(root, { me }) {
  css();
  root.classList.add('bt-game');
  root.insertAdjacentHTML('beforeend', `
  <div class="bt">
    <nav class="bt-tabs" role="tablist">
      <button type="button" role="tab" aria-selected="true" data-tab="battles">⚔️ Case Battle</button>
      <button type="button" role="tab" aria-selected="false" data-tab="cases">📦 Ládanyitás</button>
    </nav>
    <section class="bt-pane" data-pane="battles">
      <div class="bt-make">
        <div class="bt-shelf" id="btShelf"></div>
        <div class="bt-plan">
          <h3>Csata összeállítása</h3>
          <div class="bt-rounds" id="btRounds"></div>
          <div class="bt-seg" id="btSlots" role="radiogroup" aria-label="Játékosok">
            ${[2, 3, 4].map(n => `<button type="button" role="radio" aria-checked="${n === 2}" data-n="${n}">${'👤'.repeat(n)}<small>${n} játékos</small></button>`).join('')}
          </div>
          <dl class="bt-sum"><div><dt>Körök</dt><dd id="btN">0</dd></div><div><dt>Átlag ládaár</dt><dd id="btAvg">0</dd></div><div class="big"><dt>Belépő</dt><dd id="btCost">0</dd></div></dl>
          <button type="button" class="bt-go" id="btCreate" disabled>⚔️ Csata indítása</button>
          <p class="bt-note">Aki összesen a legnagyobb értéket nyitja, viszi az összes kinyitott tárgyat. Döntetlennél sorsolás.</p>
        </div>
      </div>
      <header class="bt-h"><h3>Nyitott csaták</h3><span class="bt-live">● élő</span></header>
      <div class="bt-list" id="btOpen"></div>
      <header class="bt-h"><h3>Legutóbbi csaták</h3></header>
      <div class="bt-list done" id="btDone"></div>
    </section>
    <section class="bt-pane" data-pane="cases" hidden>
      <div class="bt-cases" id="btCases"></div>
    </section>
  </div>
  <div class="bt-modal" id="btModal" hidden><div class="bt-box"></div></div>`);
  const $ = s => root.querySelector(s);
  let cases = CASES.map(c => ({ ...c, items: null })), rounds = JSON.parse(localStorage.getItem('apex-bt-rounds') || '["gingerbread","snowflake"]').filter(id => CASES.some(c => c.id === id)), slots = 2;
  let lists = { open: [], done: [] }, view = null, busy = false, skew = 0;
  const caseOf = id => cases.find(c => c.id === id) || CASES.find(c => c.id === id);

  // ---- fülek
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b));
    root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.tab; }); sfx.tick();
  }));

  // ---- csata összeállítása
  $('#btShelf').innerHTML = CASES.map(c => `<button type="button" class="bt-shelf-c" data-add="${c.id}" style="--cc:${c.color}">${caseArt(c, 70)}<b>${esc(c.name)}</b><em>${fmt(c.price)}</em><i>+</i></button>`).join('');
  $('#btShelf').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (!b) return; if (rounds.length >= 12) { toast('Legfeljebb 12 kör lehet.'); return; } rounds.push(b.dataset.add); drawPlan(); sfx.chip(); });
  $('#btRounds').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; rounds.splice(+b.dataset.rm, 1); drawPlan(); sfx.tick(); });
  $('#btSlots').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; slots = +b.dataset.n; $('#btSlots').querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-checked', x === b)); sfx.tick(); });
  function drawPlan() {
    localStorage.setItem('apex-bt-rounds', JSON.stringify(rounds));
    const cost = rounds.reduce((s, id) => s + caseOf(id).price, 0);
    $('#btRounds').innerHTML = rounds.map((id, i) => { const c = caseOf(id); return `<button type="button" class="bt-r" data-rm="${i}" title="Kivétel" style="--cc:${c.color}"><small>${i + 1}.</small>${c.icon}<i>×</i></button>`; }).join('') || '<p class="bt-empty">Kattints a fenti ládákra — minden láda egy kör.</p>';
    $('#btN').textContent = rounds.length; $('#btAvg').textContent = fmt(rounds.length ? cost / rounds.length : 0); $('#btCost').textContent = fmt(cost);
    $('#btCreate').disabled = !rounds.length;
  }
  drawPlan();
  $('#btCreate').addEventListener('click', async () => {
    if (busy) return; busy = true;
    try { const b = await rpc('battle_create', { p_cases: rounds, p_slots: slots }); setBalance(b.balance); sfx.big(); openBattle(b); await poll(); }
    catch { /* toast */ } finally { busy = false; }
  });

  // ---- listák
  const seatsHtml = b => Array.from({ length: b.slots }, (_, i) => { const s = b.seats[i]; return s ? `<span class="bt-seat ${s.bot ? 'bot' : ''} ${s.uid === me.id ? 'me' : ''} ${b.status === 'done' && b.winner === i ? 'win' : ''}">${b.status === 'done' && b.winner === i ? '👑 ' : ''}${esc(s.name)}</span>` : '<span class="bt-seat free">Szabad hely</span>'; }).join('<i class="bt-x">vs</i>');
  const casesHtml = b => `<span class="bt-cs">${b.cases.slice(0, 8).map(id => `<i style="--cc:${caseOf(id).color}" title="${esc(caseOf(id).name)}">${caseOf(id).icon}</i>`).join('')}${b.cases.length > 8 ? `<em>+${b.cases.length - 8}</em>` : ''}</span>`;
  function renderLists() {
    $('#btOpen').innerHTML = lists.open.map(b => {
      const mine = b.creator === me.id, inside = b.seats.some(s => s.uid === me.id);
      return `<article class="bt-row" data-id="${b.id}">${casesHtml(b)}<div class="bt-seats">${seatsHtml(b)}</div><b class="bt-cost">${fmt(b.cost)}</b>
        <div class="bt-acts">${inside ? `<button type="button" class="bt-btn" data-act="watch">👀 Megnyitás</button>${mine ? `<button type="button" class="bt-btn gold" data-act="bots">🤖 Botok</button>${b.seats.length === 1 ? '<button type="button" class="bt-btn ghost" data-act="cancel">Visszavonás</button>' : ''}` : ''}`
          : `<button type="button" class="bt-btn" data-act="join">⚔️ Beszállok</button><button type="button" class="bt-btn ghost" data-act="watch">👀</button>`}</div></article>`;
    }).join('') || '<p class="bt-empty big">Nincs nyitott csata. Állíts össze egyet fent! 🎄</p>';
    $('#btDone').innerHTML = lists.done.map(b => `<article class="bt-row done" data-id="${b.id}">${casesHtml(b)}<div class="bt-seats">${seatsHtml(b)}</div><b class="bt-cost">${fmt((b.totals || []).reduce((s, v) => s + v, 0))}</b><div class="bt-acts"><button type="button" class="bt-btn ghost" data-act="watch">▶ Visszajátszás</button></div></article>`).join('') || '<p class="bt-empty">Még nem volt csata.</p>';
  }
  root.querySelector('[data-pane="battles"]').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b || busy) return;
    const id = +b.closest('[data-id]').dataset.id;
    const act = b.dataset.act;
    if (act === 'watch') { const bt = [...lists.open, ...lists.done].find(x => x.id === id); if (bt) openBattle(bt, act === 'watch' && bt.status === 'done' ? 'replay' : null); return; }
    busy = true;
    try {
      if (act === 'join') { const r = await rpc('battle_join', { p_id: id }); setBalance(r.balance); sfx.chip(); openBattle(r); }
      if (act === 'bots') { const r = await rpc('battle_bots', { p_id: id }); sfx.chip(); openBattle(r); }
      if (act === 'cancel') { const r = await rpc('battle_cancel', { p_id: id }); setBalance(r.balance); toast('A csata törölve, a belépőt visszakaptad.'); }
      await poll();
    } catch { /* toast */ } finally { busy = false; }
  });

  // ---- csata-nézet (ablak): oszlopok, körönként függőleges pörgetés
  function openBattle(b, mode) {
    view = { id: b.id, b, mode, shownRounds: -1, ended: false, raf: 0, replayT0: mode === 'replay' ? performance.now() : null };
    const box = $('#btModal .bt-box');
    box.innerHTML = `<button type="button" class="bt-close" aria-label="Bezárás">×</button>
      <header class="bt-vh"><div>${casesHtml(b)}</div><div class="bt-round" id="btRound"></div><b class="bt-cost">Belépő ${fmt(b.cost)}</b></header>
      <div class="bt-cols" style="--n:${b.slots}">${Array.from({ length: b.slots }, (_, i) => `
        <section class="bt-col" data-seat="${i}">
          <header><span class="bt-av">${b.seats[i]?.bot ? '🤖' : b.seats[i] ? '🧑' : '⌛'}</span><b>${esc(b.seats[i]?.name || 'Várakozás…')}</b><em class="bt-tot">0</em></header>
          <div class="bt-reel"><div class="bt-strip"></div><i class="bt-mark"></i></div>
          <div class="bt-got"></div>
        </section>`).join('')}</div>
      <div class="bt-wait" id="btWait"></div>
      <div class="bt-end" id="btEnd" hidden></div>`;
    $('#btModal').hidden = false;
    box.querySelector('.bt-close').addEventListener('click', closeBattle);
    tickBattle();
  }
  function closeBattle() { if (view) cancelAnimationFrame(view.raf); view = null; $('#btModal').hidden = true; }
  $('#btModal').addEventListener('click', e => { if (e.target === $('#btModal')) closeBattle(); });

  function reelFill(strip, caseId, result) {
    const c = caseOf(caseId), pool = (c.items || []).length ? c.items : [result];
    const tot = pool.reduce((s, i) => s + (i.chance || 1), 0);
    const pick = () => { let r = Math.random() * tot; for (const i of pool) { if ((r -= (i.chance || 1)) < 0) return i; } return pool[0]; };
    const arr = Array.from({ length: 34 }, pick); arr[30] = result;
    strip.innerHTML = arr.map((it, k) => itemCard(it, k === 30 ? 'hit' : '')).join('');
    return 30;
  }
  function tickBattle() {
    if (!view) return;
    view.raf = requestAnimationFrame(tickBattle);
    const b = view.b, box = $('#btModal .bt-box');
    if (b.status === 'open') {
      const key = 'w' + b.seats.length;
      if (view.waitKey !== key) {
        view.waitKey = key;
        $('#btWait').innerHTML = `<b>Várakozás a játékosokra… (${b.seats.length}/${b.slots})</b>${b.creator === me.id ? '<button type="button" class="bt-btn gold" id="btBots">🤖 Szabad helyek feltöltése botokkal</button>' : ''}`;
        const bb = $('#btWait #btBots'); if (bb) bb.onclick = async () => { try { const r = await rpc('battle_bots', { p_id: b.id }); view.b = r; refreshHead(); poll(); } catch { /* toast */ } };
        $('#btRound').textContent = `${b.cases.length} kör`;
      }
      return;
    }
    if (view.waitKey !== 'run') { view.waitKey = 'run'; $('#btWait').innerHTML = ''; }
    if (b.status === 'cancelled') { $('#btWait').innerHTML = '<b>A csatát visszavonták.</b>'; return; }
    // idő: a szerver „started_at"-jához igazítva (visszajátszásnál most kezdjük)
    const t = view.replayT0 != null ? performance.now() - view.replayT0 : Date.now() + skew - Date.parse(b.started_at);
    const R = b.cases.length, cur = Math.floor((t - LEAD_MS) / ROUND_MS);
    if (t < LEAD_MS) { $('#btRound').textContent = `Indul: ${Math.ceil((LEAD_MS - t) / 1000)}…`; return; }
    if (cur < R && cur !== view.shownRounds) {
      // új kör: minden oszlopban pörög a szalag
      for (let r = view.shownRounds + 1; r < cur; r++) commitRound(r);     // ha lemaradtunk, a korábbiak azonnal
      view.shownRounds = cur;
      $('#btRound').innerHTML = `<b>${cur + 1}.</b> kör / ${R} · ${esc(caseOf(b.cases[cur]).name)}`;
      box.querySelectorAll('.bt-col').forEach((col, s) => {
        const strip = col.querySelector('.bt-strip'), k = reelFill(strip, b.cases[cur], b.results[cur][s]);
        strip.style.transition = 'none'; strip.style.transform = 'translateY(0)';
        const cardH = strip.firstElementChild?.offsetHeight + 8 || 96, off = (k * cardH) - (col.querySelector('.bt-reel').clientHeight / 2 - cardH / 2) + (Math.random() - .5) * cardH * .5;
        const left = Math.max(300, SPIN_MS - Math.max(0, t - LEAD_MS - cur * ROUND_MS));
        requestAnimationFrame(() => { strip.style.transition = `transform ${left}ms cubic-bezier(.12,.8,.18,1)`; strip.style.transform = `translateY(${-off}px)`; });
        col.classList.remove('lead');
      });
      let ticks = 0; const tk = setInterval(() => { if (++ticks > 14) clearInterval(tk); sfx.tick(1 + ticks * .03); }, 160);
      setTimeout(() => { if (view?.id === b.id && view.shownRounds === cur) commitRound(cur); }, Math.max(300, SPIN_MS - Math.max(0, t - LEAD_MS - cur * ROUND_MS)) + 80);
    }
    if (cur >= R && !view.ended) {
      for (let r = view.shownRounds + 1; r < R; r++) commitRound(r);
      view.shownRounds = R; finishBattle();
    }
  }
  function commitRound(r) {
    const b = view.b, box = $('#btModal .bt-box'); if (!box || (view.committed ||= new Set()).has(r)) return; view.committed.add(r);
    const totals = Array(b.slots).fill(0);
    for (let q = 0; q <= r; q++) b.results[q].forEach((it, s) => { totals[s] += it.value; });
    const best = Math.max(...totals);
    box.querySelectorAll('.bt-col').forEach((col, s) => {
      const it = b.results[r][s];
      col.querySelector('.bt-got').insertAdjacentHTML('afterbegin', itemCard(it, 'new'));
      col.querySelector('.bt-tot').textContent = fmt(totals[s]);
      col.classList.toggle('lead', totals[s] === best && best > 0);
      if (['legendary', 'mythic'].includes(it.rarity)) { col.classList.remove('jack'); void col.offsetWidth; col.classList.add('jack'); sfx.big(); }
    });
    sfx.chip();
  }
  function finishBattle() {
    view.ended = true;
    const b = view.b, box = $('#btModal .bt-box'), w = b.winner, seat = b.seats[w];
    const all = b.results.flat(), sum = all.reduce((s, i) => s + i.value, 0);
    box.querySelectorAll('.bt-col').forEach((col, s) => col.classList.toggle('winner', s === w));
    $('#btRound').innerHTML = '🏁 Vége!';
    const iWon = seat?.uid === me.id;
    $('#btEnd').hidden = false;
    $('#btEnd').innerHTML = `<div class="bt-crown">👑</div><b>${esc(seat?.name || '?')} nyert!</b><span>${fmt(sum)} coin értékű tárgy (${all.length} db)${iWon ? ' — mind a tiéd, megtalálod a leltáradban 🎁' : ''}</span>
      <div class="bt-won">${all.sort((p, q) => q.value - p.value).slice(0, 14).map(i => itemCard(i)).join('')}</div>
      <button type="button" class="bt-btn gold" data-again>🔁 Ugyanez még egyszer</button>`;
    $('#btEnd [data-again]').onclick = async () => { try { const r = await rpc('battle_create', { p_cases: b.cases, p_slots: b.slots }); setBalance(r.balance); openBattle(r); poll(); } catch { /* toast */ } };
    if (iWon && view.mode !== 'replay') { sfx.big(); coinBurst($('#btEnd'), sum); confetti(box); } else if (view.mode !== 'replay') sfx.lose();
    if (view.mode !== 'replay' && b.seats.some(x => x.uid === me.id)) dispatchEvent(new CustomEvent('cz:result', { detail: { win: iWon, big: iWon && sum >= b.cost * 4 } }));
  }
  function refreshHead() {
    if (!view) return; const box = $('#btModal .bt-box'), b = view.b;
    box.querySelectorAll('.bt-col').forEach((col, i) => { col.querySelector('header b').textContent = b.seats[i]?.name || 'Várakozás…'; col.querySelector('.bt-av').textContent = b.seats[i]?.bot ? '🤖' : b.seats[i] ? '🧑' : '⌛'; });
  }
  function confetti(host) {
    if (reduce) return;
    for (let i = 0; i < 70; i++) {
      const c = document.createElement('i'); c.className = 'bt-conf'; c.style.cssText = `left:${Math.random() * 100}%;--h:${Math.random() * 360};--d:${1.6 + Math.random() * 1.6}s;--r:${Math.random() * 720 - 360}deg;--x:${(Math.random() - .5) * 160}px`;
      host.append(c); setTimeout(() => c.remove(), 3600);
    }
  }

  // ---- egyszerű ládanyitás (vízszintes szalag)
  function renderCases() {
    $('#btCases').innerHTML = cases.map(c => `<article class="bt-cc" style="--cc:${c.color}">
      ${caseArt(c, 120)}<h4>${esc(c.name)}</h4><b>${fmt(c.price)} coin</b>
      <button type="button" class="bt-go" data-open="${c.id}">Nyitás</button>
      <details><summary>Tartalom és esélyek</summary><ul>${(c.items || []).map(i => `<li style="--rc:${RARITY_COLOR[i.rarity]}"><span>${icon(i)} ${esc(i.name)}</span><em>${fmt(i.value)}</em><small>${(i.chance * 100).toLocaleString('hu-HU', { maximumFractionDigits: i.chance < .01 ? 3 : 1 })}%</small></li>`).join('')}</ul></details>
    </article>`).join('');
  }
  $('#btCases').addEventListener('click', async e => {
    const b = e.target.closest('[data-open]'); if (!b || busy) return;
    const c = caseOf(b.dataset.open); busy = true;
    try { const r = await rpc('case_open', { p_case: c.id, p_idem: uuid() }); await spinCase(c, r.item); setBalance(r.balance); }
    catch { /* toast */ } finally { busy = false; }
  });
  async function spinCase(c, item) {
    const box = $('#btModal .bt-box'); view = null;
    box.innerHTML = `<button type="button" class="bt-close" aria-label="Bezárás">×</button><h3 class="bt-ch">${c.icon} ${esc(c.name)}</h3>
      <div class="bt-hreel"><div class="bt-hstrip"></div><i class="bt-hmark"></i></div><div class="bt-hres" hidden></div>`;
    $('#btModal').hidden = false; box.querySelector('.bt-close').onclick = closeBattle;
    const strip = box.querySelector('.bt-hstrip'), pool = c.items || [];
    const tot = pool.reduce((s, i) => s + i.chance, 0) || 1, pick = () => { let r = Math.random() * tot; for (const i of pool) { if ((r -= i.chance) < 0) return i; } return pool[0] || item; };
    const arr = Array.from({ length: 56 }, pick); arr[50] = item;
    strip.innerHTML = arr.map((it, k) => itemCard(it, k === 50 ? 'hit' : '')).join('');
    await sleep(60);
    const w = strip.firstElementChild.offsetWidth + 10, reel = box.querySelector('.bt-hreel');
    const off = 50 * w - reel.clientWidth / 2 + w / 2 + (Math.random() - .5) * w * .6;
    const dur = reduce ? 700 : 5200;
    strip.style.transition = `transform ${dur}ms cubic-bezier(.1,.75,.15,1)`; strip.style.transform = `translateX(${-off}px)`;
    let n = 0; const tk = setInterval(() => { if (++n > 26) clearInterval(tk); sfx.tick(1 + n * .02); }, 120 + n * 8);
    await sleep(dur + 150);
    const big = item.value >= c.price;
    const res = box.querySelector('.bt-hres'); res.hidden = false;
    res.innerHTML = `${itemCard(item, 'hit')}<b>${big ? 'Szép húzás! 🎉' : 'Megvan!'}</b><span>${esc(item.name)} · ${RAR[item.rarity]} · ${fmt(item.value)} coin — a leltáradba került</span>
      <div class="bt-hacts"><button type="button" class="bt-go" data-again>Még egy (${fmt(c.price)})</button></div>`;
    if (big) { sfx.big(); confetti(box); } else sfx.win();
    dispatchEvent(new CustomEvent('cz:result', { detail: { win: big, big: item.value >= c.price * 5 } }));
    res.querySelector('[data-again]').onclick = async () => { if (busy) return; busy = true; try { const r = await rpc('case_open', { p_case: c.id, p_idem: uuid() }); await spinCase(c, r.item); setBalance(r.balance); } catch { /* toast */ } finally { busy = false; } };
  }

  // ---- frissítés
  async function poll() {
    try {
      lists = await api.rpc('battle_list'); if (lists.now) skew = Date.parse(lists.now) - Date.now();
      renderLists();
      if (view && view.b.status === 'open') { const b = [...lists.open, ...lists.done].find(x => x.id === view.id) || await api.rpc('battle_get', { p_id: view.id }); if (b) { view.b = b; refreshHead(); } }
    } catch { /* csendben */ }
  }
  api.rpc('case_list').then(r => { cases = r; renderCases(); }).catch(() => { renderCases(); });
  const timer = setInterval(poll, 1800);
  poll();
  const onKey = e => { if (e.key === 'Escape' && !$('#btModal').hidden) closeBattle(); };
  addEventListener('keydown', onKey);
  return () => { clearInterval(timer); closeBattle(); removeEventListener('keydown', onKey); root.classList.remove('bt-game'); };
}
