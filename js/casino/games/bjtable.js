// =====================================================================
//  KÖZÖS BLACKJACK-ASZTAL (033_community.sql: bjt_*)
//  5 hely, mindenki ugyanaz az osztó ellen, valós időben.
//  A paklit és az osztó lefordított lapját a szerver őrzi.
// =====================================================================
import { api } from '../../backend.js';
import { shell, betControl, sfx, fmt, esc, setBalance, toast } from '../core.js';

const SUIT = ['♠', '♥', '♦', '♣'], RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const RES = { win: ['Nyert', 'ok'], bj: ['Blackjack!', 'ok'], push: ['Döntetlen', ''], lose: ['Vesztett', 'bad'], bust: ['Besokallt', 'bad'] };
const NAMES = { 1: '🟢 Seszták-asztal', 2: '💎 VIP asztal' };

export function mount(root, { me }) {
  const { stage, panel } = shell(root);
  let table = +(sessionStorage.getItem('bjt-table') || 1) === 2 ? 2 : 1;
  stage.innerHTML = `<div class="bjt">
    <div class="bjt-tabs">${[1, 2].map(t => `<button type="button" data-t="${t}">${NAMES[t]}</button>`).join('')}</div>
    <div class="bjt-felt">
      <div class="bjt-dealer"><h4>Osztó <b class="bjt-dt">–</b></h4><div class="bjt-cards"></div></div>
      <div class="bjt-msg" aria-live="polite">Betöltés…</div>
      <div class="bjt-seats">${[0, 1, 2, 3, 4].map(i => `<div class="bjt-seat" data-seat="${i}"></div>`).join('')}</div>
    </div></div>`;
  const bet = betControl(panel, { key: 'bjtable', value: 50 });
  panel.insertAdjacentHTML('beforeend', `
    <p class="note bjt-hint">Válassz egy üres helyet az asztalnál, és ülj le a téteddel. Az első tét után 12 másodperc múlva jön az osztás.</p>
    <div class="row3">
      <button class="mini" type="button" data-a="hit" disabled title="H">Lap</button>
      <button class="mini" type="button" data-a="stand" disabled title="S">Megállok</button>
      <button class="mini" type="button" data-a="double" disabled title="D">Duplázás</button>
    </div>
    <button class="mini bjt-cancel" type="button" data-a="cancel" hidden>Tét visszavonása</button>
    <p class="note">Mindenki ugyanaz ellen az osztó ellen játszik. Egy lépésre 20 mp jut, utána automatikusan megállsz. A blackjack 3:2-t fizet, az osztó 17-nél megáll.<br>Billentyűk: <b>H</b> lap, <b>S</b> megállok, <b>D</b> duplázás.</p>`);
  const btn = a => panel.querySelector(`[data-a=${a}]`);
  const msg = stage.querySelector('.bjt-msg'), dCards = stage.querySelector('.bjt-dealer .bjt-cards'), dTot = stage.querySelector('.bjt-dt');
  let s = null, off = 0, busy = false, dead = false, sig = {}, lastRound = -1, lastPhase = '', lastBal = null;

  const cardHtml = c => {
    if (c < 0) return '<div class="pc down"><div class="in"><div class="f"></div><div class="b"></div></div></div>';
    const r = RANK[c % 13], su = SUIT[Math.floor(c / 13) % 4], red = su === '♥' || su === '♦';
    return `<div class="pc" aria-label="${r} ${su}"><div class="in"><div class="f ${red ? 'red' : ''}"><span class="c1">${r}</span><span class="c2">${su}</span><span class="c3">${r}</span></div><div class="b"></div></div></div>`;
  };
  const setCards = (el, key, cards) => {
    const k = JSON.stringify(cards || []);
    if (sig[key] === k) return;
    const prev = sig[key] ? JSON.parse(sig[key]) : [];
    sig[key] = k;
    // csak az új lapok kapnak osztás-animációt
    if (prev.length && prev.length <= cards.length && prev.every((c, i) => c === cards[i] || c === -1)) {
      prev.forEach((c, i) => { if (c === -1 && cards[i] !== -1) el.children[i]?.replaceWith(Object.assign(document.createElement('div'), { innerHTML: cardHtml(cards[i]) }).firstChild); });
      cards.slice(prev.length).forEach(c => { el.insertAdjacentHTML('beforeend', cardHtml(c)); sfx.card?.(); });
    } else el.innerHTML = (cards || []).map(cardHtml).join('');
    el.querySelectorAll('.pc').forEach((p, i) => { if (i < prev.length) p.style.animation = 'none'; });
  };
  const secs = () => s?.deadline ? Math.max(0, Math.ceil((s.deadline - (Date.now() + off)) / 1000)) : 0;
  const mySeat = () => s?.seats.findIndex(o => o && o.uid === me.id) ?? -1;

  function paint() {
    if (!s || dead) return;
    stage.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', +b.dataset.t === table));
    const mine = mySeat(), myTurn = s.phase === 'play' && s.turn === mine && mine >= 0;
    // osztó
    setCards(dCards, 'd', s.dealer || []);
    dTot.textContent = s.dealer_total ?? (s.dealer?.length ? '?' : '–');
    // helyek
    stage.querySelectorAll('.bjt-seat').forEach(el => {
      const i = +el.dataset.seat, o = s.seats[i];
      el.classList.toggle('turn', s.phase === 'play' && s.turn === i);
      el.classList.toggle('me', !!o && o.uid === me.id);
      el.classList.toggle('empty', !o);
      if (!o) {
        sig['s' + i] = null;
        el.innerHTML = s.phase === 'bet' && mine < 0 ? `<button type="button" class="bjt-sit" data-sit="${i}">＋ Ide ülök</button>` : '<span class="bjt-free">üres hely</span>';
        return;
      }
      const u = o.user || {}, res = o.res && RES[o.res];
      if (!el.querySelector('.bjt-cards') || el.dataset.uid !== o.uid) {
        el.dataset.uid = o.uid; sig['s' + i] = null;
        el.innerHTML = `<div class="bjt-cards"></div><div class="bjt-tot"></div><div class="bjt-who"></div><div class="bjt-bar"><i></i></div>`;
      }
      setCards(el.querySelector('.bjt-cards'), 's' + i, o.cards || []);
      el.querySelector('.bjt-tot').innerHTML = o.cards?.length ? `<b>${o.total}</b>${res ? `<span class="bjt-res ${res[1]}">${res[0]}${o.pay > o.bet ? ` +${fmt(o.pay - o.bet)}` : ''}</span>` : o.st === 'bj' ? '<span class="bjt-res ok">Blackjack!</span>' : o.st === 'bust' ? '<span class="bjt-res bad">Besokallt</span>' : o.st === 'stand' ? '<span class="bjt-res">Megállt</span>' : ''}` : '<span class="bjt-res">vár az osztásra</span>';
      el.querySelector('.bjt-who').innerHTML = `${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="">` : `<i style="background:${esc(u.color || '#556')}">${esc((u.display_name || u.username || '?')[0].toUpperCase())}</i>`}<b style="color:${esc(u.color || '#fff')}" data-uid="${esc(o.uid)}">${o.uid === me.id ? 'Te' : esc(u.display_name || u.username || '?')}</b><span class="bjt-chip">${fmt(o.bet)}${o.dbl ? ' ×2' : ''}</span>`;
    });
    // üzenet
    const n = secs();
    stage.querySelectorAll('.bjt-seat.turn .bjt-bar i').forEach(b => { b.style.width = Math.min(100, n / 20 * 100) + '%'; });
    const turnName = s.seats[s.turn]?.uid === me.id ? 'Te jössz!' : `${esc(s.seats[s.turn]?.user?.display_name || s.seats[s.turn]?.user?.username || '')} lép`;
    msg.innerHTML = s.phase === 'bet' ? (s.seats.some(Boolean) ? `Tétrakás… osztás <b>${n}</b> mp múlva` : 'Várjuk a játékosokat. Ülj le elsőként!')
      : s.phase === 'play' ? `<b>${turnName}</b> · ${n} mp` : s.phase === 'done' ? `Kör vége · új kör ${n} mp múlva` : 'Az osztó húz…';
    msg.classList.toggle('hot', myTurn);
    // gombok
    const o = s.seats[mine];
    btn('hit').disabled = busy || !myTurn; btn('stand').disabled = busy || !myTurn;
    btn('double').disabled = busy || !myTurn || (o?.cards?.length !== 2);
    btn('cancel').hidden = !(s.phase === 'bet' && mine >= 0);
    bet.disable(busy || mine >= 0 || s.phase !== 'bet');
    panel.querySelector('.bjt-hint').textContent = mine >= 0
      ? (s.phase === 'bet' ? 'Ülsz. Várjuk az osztást…' : myTurn ? 'Te jössz! Lap, megállás vagy duplázás?' : s.phase === 'done' ? 'Kör vége. A következő körhöz ülj le újra.' : 'Várj, amíg sorra kerülsz.')
      : s.phase === 'bet' ? `Válassz egy üres helyet (tét: ${fmt(s.min_bet)} – ${fmt(s.max_bet)} coin).` : 'Most megy egy kör. A következőbe beülhetsz.';
    // kör vége: eredmény
    if (s.phase === 'done' && lastPhase !== 'done' && o && s.round !== lastRound) {
      lastRound = s.round;
      const r = RES[o.res] || ['', ''];
      if (o.pay > o.bet) { sfx.win?.(); toast(`🃏 ${r[0]}! +${fmt(o.pay - o.bet)} coin`, 'ok'); }
      else if (o.pay === o.bet) toast('🃏 Döntetlen, a tét visszajár.');
      else { sfx.lose?.(); toast(`🃏 ${r[0]}. −${fmt(o.bet)} coin`, 'err'); }
    }
    if (myTurn && lastPhase !== 'myturn') sfx.tick?.();
    lastPhase = myTurn ? 'myturn' : s.phase;
    if (s.balance != null && !busy && s.balance !== lastBal) { lastBal = s.balance; setBalance(Number(s.balance)); }
  }

  async function pull() {
    if (dead) return;
    try { const v = await api.rpc('bjt_state', { p_table: table }); if (dead) return; s = v; off = s.now - Date.now(); paint(); }
    catch (e) { msg.textContent = /bjt_state|function|exist/i.test(e?.message) ? 'A közös asztalhoz még le kell futtatni a 033-as adatbázis-frissítést.' : (e?.message || 'Hiba'); }
  }
  async function act(fn, args) {
    if (busy) return; busy = true; paint();
    try { s = await api.rpc(fn, { p_table: table, ...args }); off = s.now - Date.now(); }
    catch (e) { toast(esc(e?.message || 'Hiba'), 'err'); sfx.err?.(); }
    busy = false; paint();
  }
  stage.addEventListener('click', e => {
    const t = e.target.closest('[data-t]');
    if (t && +t.dataset.t !== table) { table = +t.dataset.t; sessionStorage.setItem('bjt-table', table); sig = {}; s = null; stage.querySelectorAll('.bjt-seat').forEach(x => { x.innerHTML = ''; x.dataset.uid = ''; }); dCards.innerHTML = ''; pull(); return; }
    const sit = e.target.closest('[data-sit]');
    if (sit) act('bjt_bet', { p_seat: +sit.dataset.sit, p_bet: bet.get() });
  });
  panel.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'cancel') act('bjt_cancel'); else act('bjt_act', { p_action: a });
  });
  const key = e => {
    if (e.target.closest('input,textarea') || !s) return;
    const k = e.key.toLowerCase(), m = { h: 'hit', s: 'stand', d: 'double' }[k];
    if (m && !btn(m).disabled) act('bjt_act', { p_action: m });
  };
  addEventListener('keydown', key);
  pull();
  const iv = setInterval(pull, 1000), tick = setInterval(() => s && paint(), 250);
  return () => { dead = true; clearInterval(iv); clearInterval(tick); removeEventListener('keydown', key); };
}
