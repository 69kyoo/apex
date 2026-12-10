// =====================================================================
//  CSIRKE A SZTRÁDÁN — sávról sávra lépsz; minden lépésnél a szerver
//  dönti el, hogy elüt-e egy autó. Bármikor kiszállhatsz.
// =====================================================================
import { call, shell, betControl, segmented, sfx, fmt, fmtX, banner, setBalance, coinBurst, sleep, reduce } from '../core.js';

const DIFF = { easy: ['Könnyű', 24], medium: ['Közepes', 20], hard: ['Nehéz', 16], daredevil: ['Vakmerő', 10] };
const CARS = ['🚗', '🚕', '🚙', '🏎️', '🚓', '🚐', '🛻'];

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<div class="ck"><div class="ck-road"></div></div>`;
  const wrap = stage.querySelector('.ck'), road = stage.querySelector('.ck-road');

  const bet = betControl(panel, { key: 'chicken', value: 20 });
  const diff = segmented(panel, { label: 'Nehézség', options: Object.entries(DIFF).map(([k, [t]]) => [k, t]), value: localStorage.getItem('apex-chicken-diff') || 'medium',
    onChange: v => { localStorage.setItem('apex-chicken-diff', v); if (!live()) build(preview(v), 0); } });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button">Indítás</button>
    <button class="mini step" type="button" disabled>🐔 Lépés a következő sávba</button>
    <p class="note">Vezesd át a csirkét Seszták bácsi sztrádáján. Minden átjutott sávval nő a szorzó, de bármikor elütheti egy autó. Szállj ki időben! Nehezebb fokozaton kevesebb sáv, de sokkal nagyobb szorzók.</p>`);
  const go = panel.querySelector('.go'), stepBtn = panel.querySelector('.step');

  let cur = null, busy = false, carT = 0, chick = null;
  const live = () => cur && !cur.done;
  // szorzók előnézete (ugyanaz a képlet, mint a szerveren)
  function preview(d) { const s = { easy: .96, medium: .88, hard: .78, daredevil: .6 }[d], n = DIFF[d][1]; return Array.from({ length: n }, (_, i) => Math.floor(0.97 / Math.pow(s, i + 1) * 100 + 1e-9) / 100); }

  function build(mults, step) {
    road.innerHTML = `<div class="ck-side start"><span>START</span></div>${mults.map((m, i) => `<div class="ck-lane${i < step ? ' done' : ''}" data-l="${i + 1}"><i class="bar">🚧</i><b class="tag">${fmtX(m)}</b></div>`).join('')}<div class="ck-side end"><span>🏁<br>CÉL</span></div><div class="ck-hen">🐔</div>`;
    chick = road.querySelector('.ck-hen');
    place(step, true);
  }
  function laneEl(k) { return road.querySelector(`.ck-lane[data-l="${k}"]`); }
  function place(k, instant) {
    const el = k === 0 ? road.querySelector('.ck-side.start') : laneEl(k);
    if (!el) return;
    chick.style.transition = instant || reduce ? 'none' : '';
    chick.style.left = (el.offsetLeft + el.offsetWidth / 2) + 'px';
    road.querySelectorAll('.ck-lane').forEach(l => l.classList.toggle('cur', Number(l.dataset.l) === k));
    const target = el.offsetLeft - wrap.clientWidth / 2 + el.offsetWidth / 2;
    wrap.scrollTo({ left: Math.max(0, target), behavior: instant || reduce ? 'auto' : 'smooth' });
  }
  function car(lane, { hit = false } = {}) {
    const l = laneEl(lane); if (!l) return;
    const c = document.createElement('span'); c.className = 'ck-car' + (hit ? ' hit' : ''); c.textContent = CARS[Math.floor(Math.random() * CARS.length)];
    c.style.setProperty('--d', (hit ? .55 : 1.1 + Math.random() * 1.4) + 's');
    l.append(c); c.addEventListener('animationend', () => c.remove());
  }
  function traffic() {
    clearInterval(carT);
    carT = setInterval(() => {
      if (document.hidden || !road.isConnected) return;
      const step = cur ? cur.step : 0, n = road.querySelectorAll('.ck-lane').length;
      const lane = step + 1 + Math.floor(Math.random() * Math.min(6, n - step));
      if (lane <= n && !(live() && lane === step)) car(lane);
    }, reduce ? 1500 : 420);
  }
  function controls() {
    const L = live();
    bet.disable(busy || L); diff.disable(busy || L);
    stepBtn.disabled = busy || !L;
    go.className = L ? 'go alt' : 'go';
    go.textContent = L ? (cur.step ? `Kiszállás · ${fmt(cur.bet * cur.mult)}` : 'Lépj az első sávba') : 'Indítás';
    go.disabled = busy || (L && !cur.step);
  }
  async function end(v) {
    if (v.result === 'cashed') {
      chick.classList.add('happy');
      hist.add(fmtX(v.mult), true); sfx.win(); banner(stage, true, fmtX(v.mult), `+${fmt(v.payout)} coin`);
      coinBurst(chick, v.payout); setTimeout(() => setBalance(v.balance), 650);
    } else {
      hist.add(`${v.hit_lane}. sáv`, false); banner(stage, false, 'Elütötték!', `−${fmt(v.bet)} coin`); setBalance(v.balance);
    }
  }
  async function start() {
    busy = true; controls();
    try {
      const v = await call('casino_chicken_start', { p_bet: bet.get(), p_diff: diff.get() });
      cur = v; setBalance(v.balance); build(v.mults, 0); sfx.chip();
    } catch {}
    busy = false; controls();
  }
  async function step() {
    if (!live() || busy) return;
    busy = true; controls();
    try {
      const v = await call('casino_chicken_step', { p_id: cur.id });
      if (v.done && v.result === 'hit') {
        // előreugrik, és jön az autó
        place(v.hit_lane); sfx.whoosh(); await sleep(reduce ? 0 : 260);
        car(v.hit_lane, { hit: true }); await sleep(reduce ? 0 : 300);
        sfx.boom(); chick.textContent = '🍗'; chick.classList.add('dead'); stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 500);
        cur = v; await end(v);
      } else {
        cur = v; place(v.step); sfx.tick(1 + v.step * .04); laneEl(v.step)?.classList.add('done');
        if (v.done) { await sleep(reduce ? 0 : 400); await end(v); }
      }
    } catch {}
    busy = false; controls();
  }
  async function cashout() {
    busy = true; controls();
    try { const v = await call('casino_chicken_cashout', { p_id: cur.id }); cur = v; await end(v); } catch {}
    busy = false; controls();
  }
  go.addEventListener('click', () => live() ? cashout() : start());
  stepBtn.addEventListener('click', step);
  road.addEventListener('click', e => { const l = e.target.closest('.ck-lane'); if (l && live() && Number(l.dataset.l) === cur.step + 1) step(); });
  const onKey = e => {
    if (e.target.closest('input')) return;
    if (e.code === 'Space') { e.preventDefault(); if (live() && !stepBtn.disabled) step(); else if (!go.disabled) go.click(); }
    if (e.key === 'Enter' && live() && !go.disabled) cashout();
  };
  addEventListener('keydown', onKey);

  build(preview(diff.get()), 0); traffic();
  (async () => { try { const v = await call('casino_chicken_current'); if (v) { cur = v; build(v.mults, v.step); } } catch {} controls(); })();
  controls();
  return () => { clearInterval(carT); removeEventListener('keydown', onKey); };
}
