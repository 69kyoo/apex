// =====================================================================
//  ARANY HETES — 5×3 nyerőgép, 10 nyerővonal, gyémánt joker.
//  Az eredményt a szerver sorsolja; itt csak a tárcsák pörögnek.
// =====================================================================
import { call, shell, betControl, sfx, fmt, fmtX, banner, setBalance, coinBurst, sleep, reduce } from '../core.js';
import { H7 } from '../slotmath.js';

export const SYM = { C: '🍒', L: '🍋', O: '🍊', G: '🍇', B: '🔔', S: '⭐', 7: '<i class="s7">7</i>', W: '💎' };
const NAME = { C: 'Cseresznye', L: 'Citrom', O: 'Narancs', G: 'Szőlő', B: 'Harang', S: 'Csillag', 7: 'Hetes', W: 'Gyémánt (joker)' };
const LINE_COL = ['#ffc93c', '#3ef0c8', '#ff4fa3', '#7c5cff', '#4fc3ff', '#ff8a3d', '#b6f24a', '#ff5b6e', '#c77dff', '#5bf0e0'];

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<div class="sl"><div class="sl-frame"><div class="sl-reels">${Array.from({ length: 5 }, (_, r) => `<div class="sl-reel" data-r="${r}"><div class="sl-strip"></div></div>`).join('')}</div><svg class="sl-lines" viewBox="0 0 500 300" preserveAspectRatio="none"></svg></div>
    <div class="sl-info" id="slInfo">10 nyerővonal · a gyémánt bármit helyettesít</div></div>`;
  const reels = [...stage.querySelectorAll('.sl-reel')], linesSvg = stage.querySelector('.sl-lines'), info = stage.querySelector('#slInfo');

  const bet = betControl(panel, { key: 'slot', value: 10 });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button">Pörgetés</button>
    <div class="row3"><button class="mini" type="button" data-auto="10">Auto 10</button><button class="mini" type="button" data-auto="25">Auto 25</button><button class="mini" type="button" data-pay>Kifizetések</button></div>
    <div class="sl-pay" hidden>${['W', '7', 'S', 'B', 'G', 'O', 'L', 'C'].map(k => `<div><span>${SYM[k]}</span><b>${H7.pay[k].map(fmtX).join(' · ')}</b></div>`).join('')}<p class="note">3 / 4 / 5 egyforma balról, egy vonalon, a teljes tét szorzójában.</p></div>
    <p class="note">Klasszikus gyümölcsös gép, 10 nyerővonallal. Három egyforma szimbólum balról jobbra egy vonalon már nyer. Szóköz = pörgetés.</p>`);
  const go = panel.querySelector('.go'), payBox = panel.querySelector('.sl-pay');
  panel.querySelector('[data-pay]').addEventListener('click', () => { payBox.hidden = !payBox.hidden; sfx.tick(); });

  let busy = false, auto = 0;
  const rand = () => H7.sym[Math.floor(Math.random() * 7)];
  const cell = s => `<div class="sl-c" data-s="${s}">${SYM[s]}</div>`;
  // kezdő képernyő
  reels.forEach(r => { r.querySelector('.sl-strip').innerHTML = [rand(), rand(), rand()].map(cell).join(''); });

  function controls() {
    go.disabled = busy && !auto; bet.disable(busy || auto > 0);
    go.textContent = auto ? `Stop (${auto})` : 'Pörgetés';
    panel.querySelectorAll('[data-auto]').forEach(b => b.disabled = busy || auto > 0);
  }
  function drawLines(wins) {
    linesSvg.innerHTML = wins.map(w => {
      const pts = H7.lines[w.line].slice(0, 5).map((row, i) => `${50 + i * 100},${50 + row * 100}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="${LINE_COL[w.line]}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;
    }).join('');
  }
  async function spinReels(grid) {
    const dur = reduce ? 0 : 900;
    linesSvg.innerHTML = ''; stage.querySelectorAll('.sl-c.win').forEach(c => c.classList.remove('win'));
    await Promise.all(reels.map(async (r, i) => {
      const strip = r.querySelector('.sl-strip'), n = 14 + i * 5;
      const old = [...strip.children].slice(0, 3).map(c => c.dataset.s);
      strip.innerHTML = [...grid[i], ...Array.from({ length: n }, rand), ...old].map(cell).join('');
      if (!dur) { strip.style.transform = ''; strip.innerHTML = grid[i].map(cell).join(''); return; }
      const h = r.clientHeight / 3;
      const a = strip.animate([{ transform: `translateY(${-(n + 3) * h}px)` }, { transform: 'translateY(8px)', offset: .93 }, { transform: 'translateY(0)' }],
        { duration: dur + i * 260, easing: 'cubic-bezier(.25,.1,.3,1)' });
      const tk = setInterval(() => sfx.tick(.8), 90);
      await a.finished; clearInterval(tk); sfx.card();
      strip.innerHTML = grid[i].map(cell).join('');
    }));
  }
  async function spin() {
    if (busy) return;
    busy = true; controls();
    let res;
    try { res = await call('casino_slot', { p_bet: bet.get() }); } catch { busy = false; auto = 0; controls(); return; }
    setBalance(res.balance - res.payout);
    await spinReels(res.grid);
    if (res.wins.length) {
      drawLines(res.wins);
      for (const w of res.wins) H7.lines[w.line].slice(0, w.n).forEach((row, i) => reels[i].querySelectorAll('.sl-c')[row]?.classList.add('win'));
      info.innerHTML = res.wins.map(w => `<span style="color:${LINE_COL[w.line]}">${w.line + 1}. vonal: ${w.n}× ${SYM[w.sym]} ${fmtX(w.mult)}</span>`).join('');
      const big = res.mult >= 20;
      big ? sfx.big() : sfx.win();
      banner(stage, true, big ? 'NAGY NYERÉS!' : fmtX(res.mult), `+${fmt(res.payout)} coin`);
      hist.add(fmtX(res.mult), res.payout > bet.get());
      coinBurst(stage.querySelector('.sl-frame'), res.payout); setTimeout(() => setBalance(res.balance), 650);
      await sleep(reduce ? 200 : big ? 1800 : 1100);
    } else {
      info.textContent = 'Most nem jött össze. Pörgess újra!'; hist.add('–', false); setBalance(res.balance);
      await sleep(reduce ? 100 : 350);
    }
    busy = false;
    if (auto > 0) { auto--; controls(); if (auto > 0) return spin(); }
    controls();
  }
  go.addEventListener('click', () => { if (auto) { auto = 0; controls(); } else spin(); });
  panel.querySelectorAll('[data-auto]').forEach(b => b.addEventListener('click', () => { auto = Number(b.dataset.auto); controls(); spin(); }));
  const onKey = e => { if (e.code === 'Space' && !e.target.closest('input')) { e.preventDefault(); if (!busy && !auto) spin(); } };
  addEventListener('keydown', onKey);
  controls();
  return () => { auto = 0; removeEventListener('keydown', onKey); };
}
export { NAME };
