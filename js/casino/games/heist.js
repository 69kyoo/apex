// =====================================================================
//  KASSZAFÚRÓ — 5×4 betörős nyerőgép, 1024 nyerőút. 3+ dinamit =
//  „Széffúrás” ingyen pörgetések: a betörő begyűjti a pénzeszsákokat.
//  A teljes kört (bónusszal együtt) a szerver sorsolja egyben.
// =====================================================================
import { call, shell, betControl, sfx, fmt, fmtX, banner, setBalance, coinBurst, sleep, reduce } from '../core.js';
import { KF } from '../slotmath.js';

const SYM = { K: '🔑', F: '🔦', M: '🎭', R: '💍', D: '💎', A: '👑', X: '🦹', T: '🧨' };
const NAME = { K: 'Kulcs', F: 'Zseblámpa', M: 'Maszk', R: 'Gyűrű', D: 'Gyémánt', A: 'Korona' };
const html = s => s[0] === 'P' ? `<span class="hb">💰<b>${fmtX(Number(s.slice(1)))}</b></span>` : SYM[s];

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<div class="hs"><div class="hs-top"><span id="hsMode">Alapjáték</span><b id="hsWin">0</b></div>
    <div class="hs-grid">${Array.from({ length: 20 }, (_, i) => `<div class="hs-c" data-i="${i}"></div>`).join('')}</div>
    <div class="hs-info" id="hsInfo">3 dinamit 🧨 = Széffúrás bónusz · a betörő 🦹 joker</div></div>`;
  const cells = [...stage.querySelectorAll('.hs-c')], modeEl = stage.querySelector('#hsMode'), winEl = stage.querySelector('#hsWin'), info = stage.querySelector('#hsInfo'), box = stage.querySelector('.hs');
  const at = (reel, row) => cells[row * 5 + reel];

  const bet = betControl(panel, { key: 'heist', value: 20 });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button">Betörés!</button>
    <button class="mini" type="button" data-pay>Kifizetések és szabályok</button>
    <div class="sl-pay" hidden>${Object.keys(NAME).reverse().map(k => `<div><span>${SYM[k]}</span><b>${KF.pay[k].map(fmtX).join(' · ')}</b></div>`).join('')}
      <p class="note">3 / 4 / 5 tárcsán balról, nyerőutanként (minden kombináció külön fizet). A 🦹 betörő joker a 2–5. tárcsán.</p>
      <p class="note"><b>Széffúrás:</b> 3 / 4 / 5 🧨 dinamit = 8 / 10 / 12 ingyen pörgetés. Ott 💰 pénzeszsákok jönnek (0,5×–50×), és minden 🦹 betörő begyűjti az összes zsák értékét. Legnagyobb nyeremény: 5000×.</p></div>
    <p class="note">Rabold ki Seszták bácsi széfjét! Szóköz = pörgetés.</p>`);
  const go = panel.querySelector('.go'), payBox = panel.querySelector('.sl-pay');
  panel.querySelector('[data-pay]').addEventListener('click', () => { payBox.hidden = !payBox.hidden; sfx.tick(); });

  let busy = false;
  const rnd = () => 'KFMRDA'[Math.floor(Math.random() * 6)];
  function fill(grid) { for (let r = 0; r < 5; r++) for (let w = 0; w < 4; w++) { const c = at(r, w); c.className = 'hs-c'; c.innerHTML = html(grid[r][w]); c.dataset.s = grid[r][w]; } }
  fill(Array.from({ length: 5 }, () => Array.from({ length: 4 }, rnd)));

  async function drop(grid) {
    cells.forEach(c => c.classList.remove('win', 'grab', 'dim'));
    if (reduce) { fill(grid); return; }
    cells.forEach(c => c.classList.add('out'));
    await sleep(160);
    fill(grid);
    for (let r = 0; r < 5; r++) {
      for (let w = 0; w < 4; w++) at(r, w).animate([{ transform: 'translateY(-120%)', opacity: 0 }, { transform: 'translateY(6%)', opacity: 1, offset: .8 }, { transform: 'none' }], { duration: 380, delay: r * 90 + (3 - w) * 25, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' });
      setTimeout(() => sfx.card(), r * 90 + 200);
    }
    await sleep(380 + 4 * 90 + 120);
    if (grid.flat().some(s => s === 'T')) cells.filter(c => c.dataset.s === 'T').forEach(c => c.classList.add('win'));
  }
  function showWins(grid, wins) {
    for (const w of wins) for (let r = 0; r < w.n; r++) for (let row = 0; row < 4; row++) { const s = grid[r][row]; if (s === w.sym || s === 'X') at(r, row).classList.add('win'); }
    if (wins.length) info.innerHTML = wins.map(w => `<span>${SYM[w.sym]} ${w.n} tárcsa · ${w.ways} út · ${fmtX(w.mult)}</span>`).join('');
  }
  let shown = 0;
  function addWin(mult, b) {
    const from = shown, to = shown + mult; shown = to;
    if (reduce) { winEl.textContent = fmt(b * to); return; }
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 600); winEl.textContent = fmt(b * (from + (to - from) * k)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  async function spin() {
    if (busy) return;
    busy = true; go.disabled = true; bet.disable(true);
    const b = bet.get();
    let res;
    try { res = await call('casino_heist', { p_bet: b }); } catch { busy = false; go.disabled = false; bet.disable(false); return; }
    setBalance(res.balance - res.payout);
    shown = 0; winEl.textContent = '0'; modeEl.textContent = 'Alapjáték'; box.classList.remove('bonus'); info.textContent = '';
    await drop(res.grid);
    showWins(res.grid, res.wins);
    if (res.base > 0) { addWin(res.base, b); sfx.win(); await sleep(reduce ? 100 : 900); }
    if (res.spins.length) {
      sfx.big(); box.classList.add('bonus');
      banner(stage, true, 'SZÉFFÚRÁS!', `${res.spins.length} ingyen pörgetés`);
      await sleep(reduce ? 300 : 1900);
      for (let i = 0; i < res.spins.length; i++) {
        const sp = res.spins[i];
        modeEl.textContent = `Széffúrás · ${i + 1} / ${res.spins.length}`; info.textContent = '';
        await drop(sp.grid);
        showWins(sp.grid, sp.wins);
        const ways = sp.mult - sp.grab;
        if (ways > 0) { addWin(ways, b); sfx.win(); await sleep(reduce ? 80 : 600); }
        if (sp.bags > 0 && sp.robbers > 0) {
          // a betörők begyűjtik a zsákokat
          cells.filter(c => c.dataset.s === 'X').forEach(c => c.classList.add('grab'));
          cells.filter(c => c.dataset.s?.[0] === 'P').forEach(c => c.classList.add('win', 'bag'));
          info.innerHTML = `<span>🦹 ×${sp.robbers} begyűjtötte: 💰 ${fmtX(sp.bags)} → <b>${fmtX(sp.grab)}</b></span>`;
          sfx.chip(); await sleep(reduce ? 80 : 500); addWin(sp.grab, b); sfx.win(); await sleep(reduce ? 100 : 900);
        } else if (sp.bags > 0) {
          info.innerHTML = '<span>💰 Zsákok, de nincs betörő, aki elvigye…</span>'; await sleep(reduce ? 80 : 500);
        } else await sleep(reduce ? 60 : 300);
      }
      box.classList.remove('bonus'); modeEl.textContent = 'Széffúrás vége';
    }
    winEl.textContent = fmt(res.payout);
    if (res.payout > 0) {
      const big = res.mult >= 20;
      big ? sfx.big() : null;
      banner(stage, true, big ? 'NAGY ZSÁKMÁNY!' : fmtX(res.mult), `+${fmt(res.payout)} coin`);
      coinBurst(stage.querySelector('.hs-grid'), res.payout); setTimeout(() => setBalance(res.balance), 650);
    } else { setBalance(res.balance); info.textContent = 'Üres a széf. Próbáld újra!'; }
    hist.add(res.payout ? fmtX(res.mult) : '–', res.payout > b);
    busy = false; go.disabled = false; bet.disable(false);
  }
  go.addEventListener('click', spin);
  const onKey = e => { if (e.code === 'Space' && !e.target.closest('input')) { e.preventDefault(); spin(); } };
  addEventListener('keydown', onKey);
  return () => removeEventListener('keydown', onKey);
}
