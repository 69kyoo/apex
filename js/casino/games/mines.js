// =====================================================================
//  AKNAMEZŐ — az aknák helyét a szerver sorsolja és titokban tartja;
//  csak a kör végén küldi el őket.
// =====================================================================
import { call, shell, betControl, segmented, sfx, fmt, fmtX, banner, setBalance, coinBurst, sleep, reduce } from '../core.js';

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<div class="mn"><div class="mn-top"><span>Szorzó <b id="mnMult">–</b></span><span>Következő mező <b id="mnNext">–</b></span></div>
    <div class="mn-grid">${Array.from({ length: 25 }, (_, i) => `<button class="mn-c" type="button" data-c="${i}" aria-label="${i + 1}. mező" disabled><span class="f"></span></button>`).join('')}</div></div>`;
  const grid = stage.querySelector('.mn-grid'), cells = [...grid.children], multEl = stage.querySelector('#mnMult'), nextEl = stage.querySelector('#mnNext');

  const bet = betControl(panel, { key: 'mines', value: 20 });
  const saved = Number(localStorage.getItem('apex-mines-n')) || 3;
  const mines = segmented(panel, { label: 'Aknák száma', options: [[1, '1'], [3, '3'], [5, '5'], [10, '10'], [15, '15'], [24, '24']], value: saved, onChange: v => { localStorage.setItem('apex-mines-n', v); idleInfo(); } });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button">Indítás</button>
    <button class="mini" type="button" data-rand disabled>🎲 Véletlen mező</button>
    <p class="note">Fedj fel mezőket. Minden gyémánttal nő a szorzó – de ha aknára lépsz, elveszik a tét. Bármikor <b>kiszállhatsz</b>, és viszed a tét × szorzót. Több akna = nagyobb szorzó.</p>`);
  const go = panel.querySelector('.go'), rnd = panel.querySelector('[data-rand]');

  let cur = null, busy = false;
  const live = () => cur && !cur.done;
  const mult = (n, k) => { let m = 0.97; for (let i = 0; i < k; i++) m *= (25 - i) / (25 - n - i); return Math.floor(m * 100 + 1e-9) / 100; };
  function idleInfo() { if (live()) return; multEl.textContent = '–'; nextEl.textContent = fmtX(mult(mines.get(), 1)); }

  function controls() {
    const L = live();
    bet.disable(busy || L); mines.disable(busy || L); rnd.disabled = busy || !L;
    cells.forEach(c => c.disabled = busy || !L || c.classList.contains('open'));
    go.className = L ? 'go alt' : 'go';
    go.textContent = L ? (cur.picks.length ? `Kiszállás · ${fmt(cur.bet * cur.mult)}` : 'Válassz egy mezőt') : 'Indítás';
    go.disabled = busy || (L && !cur.picks.length);
  }
  function paint(v, fresh) {
    if (fresh) cells.forEach(c => { c.className = 'mn-c'; c.querySelector('.f').textContent = ''; });
    for (const i of v.picks) if (!cells[i].classList.contains('open')) { cells[i].classList.add('open', 'gem'); cells[i].querySelector('.f').textContent = '💎'; }
    multEl.textContent = v.mult ? fmtX(v.mult) : '–'; nextEl.textContent = v.next ? fmtX(v.next) : '–';
  }
  async function reveal(v) {
    // a kör vége: aknák felfedése
    if (v.hit != null) { const c = cells[v.hit]; c.classList.add('open', 'boom'); c.querySelector('.f').textContent = '💣'; sfx.boom(); stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 500); await sleep(reduce ? 0 : 450); }
    const rest = (v.field || []).filter(i => i !== v.hit);
    for (const i of rest) { cells[i].classList.add('open', 'mine', 'dim'); cells[i].querySelector('.f').textContent = '💣'; }
    cells.forEach((c, i) => { if (!c.classList.contains('open')) { c.classList.add('open', 'gem', 'dim'); c.querySelector('.f').textContent = '💎'; } });
    if (v.result === 'cashed') {
      hist.add(fmtX(v.mult), true); sfx.win(); banner(stage, true, fmtX(v.mult), `+${fmt(v.payout)} coin`);
      coinBurst(grid, v.payout); setTimeout(() => setBalance(v.balance), 650);
    } else { hist.add('Akna', false); banner(stage, false, 'BUMM!', `−${fmt(v.bet)} coin`); setBalance(v.balance); }
  }
  async function start() {
    busy = true; controls();
    try {
      const v = await call('casino_mines_start', { p_bet: bet.get(), p_mines: mines.get() });
      cur = v; setBalance(v.balance); paint(v, true); sfx.chip();
    } catch {}
    busy = false; controls();
  }
  async function pick(i) {
    if (!live() || busy) return;
    busy = true; controls();
    const c = cells[i]; c.classList.add('flip');
    try {
      const v = await call('casino_mines_pick', { p_id: cur.id, p_cell: i });
      c.classList.remove('flip');
      cur = v;
      if (v.done) { if (v.result === 'cashed') paint(v); await reveal(v); }
      else { paint(v); sfx.peg(); sfx.tick(1 + v.picks.length * .05); }
    } catch { c.classList.remove('flip'); }
    busy = false; controls();
  }
  async function cashout() {
    busy = true; controls();
    try { const v = await call('casino_mines_cashout', { p_id: cur.id }); cur = v; await reveal(v); } catch {}
    busy = false; controls();
  }
  grid.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) pick(Number(b.dataset.c)); });
  go.addEventListener('click', () => live() ? cashout() : start());
  rnd.addEventListener('click', () => { const free = cells.map((c, i) => c.classList.contains('open') ? -1 : i).filter(i => i >= 0); if (free.length) pick(free[Math.floor(Math.random() * free.length)]); });
  const onKey = e => { if (e.code === 'Space' && !e.target.closest('input')) { e.preventDefault(); if (!go.disabled) go.click(); } };
  addEventListener('keydown', onKey);

  (async () => { try { const v = await call('casino_mines_current'); if (v) { cur = v; paint(v, true); } } catch {} idleInfo(); controls(); })();
  idleInfo(); controls();
  return () => removeEventListener('keydown', onKey);
}
