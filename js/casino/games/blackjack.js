// =====================================================================
//  BLACKJACK — a paklit a szerver keveri és őrzi; az osztó lefordított
//  lapját csak a leosztás végén küldi el.
// =====================================================================
import { call, shell, betControl, sfx, fmt, banner, sleep, setBalance, coinBurst, reduce } from '../core.js';
import { mountCroupier } from '../croupier3d.js';
import { maybeBigWin } from '../bigwin3d.js';

const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RES = {
  blackjack: ['Blackjack!', true], win: ['Nyertél', true], dealer_bust: ['Az osztó besokallt', true],
  push: ['Döntetlen', null], lose: ['Az osztó nyert', false], bust: ['Besokalltál', false], dealer_bj: ['Az osztónak blackjackje van', false],
};

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<div class="bj">
    <div class="hand" id="dealer"><h3>Osztó <b id="dv">–</b></h3><div class="cards"></div></div>
    <div class="mid">A blackjack 3:2-t fizet · Az osztó 17-nél megáll</div>
    <div class="hand" id="player"><div class="cards"></div><h3>Te <b id="pv">–</b></h3></div></div>`;
  const dealerEl = stage.querySelector('#dealer .cards'), playerEl = stage.querySelector('#player .cards');
  const dv = stage.querySelector('#dv'), pv = stage.querySelector('#pv');
  // a krupié (3D, Blender-modell) – ő osztja a lapokat; amíg nem töltött be, a régi módon megy
  let cr = null, dead = false;
  mountCroupier(stage, { mode: 'blackjack', layer: stage.querySelector('.bj') }).then(c => { if (dead) c?.destroy(); else cr = c; });

  const bet = betControl(panel, { key: 'blackjack', value: 20 });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button" data-a="deal">Osztás</button>
    <div class="row3">
      <button class="mini" type="button" data-a="hit" disabled title="H">Lap</button>
      <button class="mini" type="button" data-a="stand" disabled title="S">Megállok</button>
      <button class="mini" type="button" data-a="double" disabled title="D">Duplázás</button>
    </div>
    <p class="note">Billentyűk: <b>H</b> lap, <b>S</b> megállok, <b>D</b> duplázás, <b>Enter</b> új osztás.</p>`);
  const btn = a => panel.querySelector(`[data-a=${a}]`);

  let cur = null, busy = false, shownP = 0, shownD = 0;

  function cardEl(code, down = false) {
    const d = document.createElement('div'); d.className = 'pc' + (down ? ' down' : '');
    if (!code) { d.innerHTML = `<div class="in"><div class="f"></div><div class="b"></div></div>`; d.classList.add('down'); return d; }
    const r = code[0] === 'T' ? '10' : code[0], s = SUIT[code[1]], red = code[1] === 'H' || code[1] === 'D';
    d.innerHTML = `<div class="in"><div class="f ${red ? 'red' : ''}"><span class="c1">${r}</span><span class="c2">${s}</span><span class="c3">${r}</span></div><div class="b"></div></div>`;
    d.setAttribute('aria-label', `${r} ${s}`);
    return d;
  }
  function setFace(el, code) {
    const r = code[0] === 'T' ? '10' : code[0], s = SUIT[code[1]], red = code[1] === 'H' || code[1] === 'D';
    const f = el.querySelector('.f'); f.className = 'f' + (red ? ' red' : ''); f.innerHTML = `<span class="c1">${r}</span><span class="c2">${s}</span><span class="c3">${r}</span>`;
  }
  function controls() {
    const live = cur && !cur.done;
    btn('deal').disabled = busy || live; bet.disable(busy || live);
    btn('hit').disabled = busy || !live; btn('stand').disabled = busy || !live; btn('double').disabled = busy || !live || !cur.can_double;
  }
  async function show(v, fresh) {
    if (fresh) { dealerEl.innerHTML = ''; playerEl.innerHTML = ''; shownP = 0; shownD = 0; dv.textContent = '–'; pv.textContent = '–'; }
    const gap = reduce ? 0 : 260;
    // egy lap az asztalra: a krupié dobja oda (3D), a helyén felfordul
    const put = async (wrap, el, extra = 0) => {
      if (!cr) { wrap.append(el); sfx.card(); await sleep(gap + extra); return; }
      const faceUp = !el.classList.contains('down');
      el.classList.add('c3d', 'c3d-wait', 'down'); wrap.append(el);
      const r = el.getBoundingClientRect(), b = stage.getBoundingClientRect();
      await cr.deal({ left: r.left - b.left, top: r.top - b.top, width: r.width, height: r.height });
      el.classList.remove('c3d-wait'); sfx.card();
      if (faceUp) { void el.offsetWidth; requestAnimationFrame(() => el.classList.remove('down')); await sleep(80 + extra); }
    };
    // kezdő osztás sorrendje: játékos, osztó, játékos, osztó
    if (fresh) {
      for (let i = 0; i < 2; i++) {
        await put(playerEl, cardEl(v.player[i])); shownP++;
        await put(dealerEl, cardEl(v.dealer[i], v.dealer[i] == null)); shownD++;
      }
    }
    while (shownP < v.player.length) { await put(playerEl, cardEl(v.player[shownP])); shownP++; }
    pv.textContent = v.player_value;
    if (v.done) {
      // lefordított lap felfordítása, majd az osztó további lapjai
      const hole = dealerEl.children[1];
      if (hole && hole.classList.contains('down')) { setFace(hole, v.dealer[1]); await sleep(60); hole.classList.remove('down'); sfx.card(); await sleep(gap + 200); }
      while (shownD < v.dealer.length) { await put(dealerEl, cardEl(v.dealer[shownD]), 120); shownD++; }
      dv.textContent = v.dealer_value;
    } else {
      const up = v.dealer[0]; dv.textContent = up ? (up[0] === 'A' ? '11' : 'TJQK'.includes(up[0]) ? '10' : up[0]) : '–';
    }
  }
  function settle(v) {
    const [txt, win] = RES[v.result] || [v.result, false];
    hist.add(txt.replace('!', ''), !!win);
    banner(stage, win !== false, txt, v.payout > 0 ? `+${fmt(v.payout)} coin` : win === null ? 'A tét visszajár' : `−${fmt(v.bet)} coin`);
    if (win) sfx.win(); else if (win === false) sfx.lose();
    if (v.payout > 0) { coinBurst(playerEl, v.payout); setTimeout(() => setBalance(v.balance), 650); } else setBalance(v.balance);
    maybeBigWin(v);
  }
  async function act(a) {
    if (busy) return;
    busy = true; controls();
    try {
      if (a === 'deal') {
        const v = await call('casino_bj_start', { p_bet: bet.get() });
        setBalance(v.balance - (v.done ? v.payout : 0));
        cur = v; await show(v, true); if (v.done) settle(v);
      } else {
        const v = await call('casino_bj_action', { p_id: cur.id, p_action: a });
        if (a === 'double') setBalance(v.balance - v.payout);
        else if (!v.done) setBalance(v.balance);
        cur = v; await show(v, false); if (v.done) settle(v);
      }
    } catch {}
    busy = false; controls();
  }
  panel.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) act(a); });
  function onKey(e) {
    if (e.target.closest('input')) return;
    const k = e.key.toLowerCase();
    if (k === 'h' && !btn('hit').disabled) act('hit');
    if (k === 's' && !btn('stand').disabled) act('stand');
    if (k === 'd' && !btn('double').disabled) act('double');
    if (k === 'enter' && !btn('deal').disabled) act('deal');
  }
  addEventListener('keydown', onKey);

  // a lapok enyhén a kurzor felé dőlnek
  function tilt(e) {
    if (reduce) return;
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    stage.querySelectorAll('.pc .in').forEach(el => { if (!el.parentElement.classList.contains('down')) el.style.transform = `rotateY(${x * 18}deg) rotateX(${-y * 12}deg)`; else el.style.transform = ''; });
  }
  stage.addEventListener('pointermove', tilt);
  stage.addEventListener('pointerleave', () => stage.querySelectorAll('.pc .in').forEach(el => el.style.transform = ''));

  // félbehagyott leosztás visszatöltése
  (async () => {
    try { const v = await call('casino_bj_current'); if (v) { cur = v; await show(v, true); } } catch {}
    controls();
  })();
  controls();
  return () => { dead = true; cr?.destroy(); removeEventListener('keydown', onKey); };
}
