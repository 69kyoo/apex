// =====================================================================
//  SESZTÁK TŐZSDE — a teljes árfolyamot a szerver sorsolja induláskor,
//  de csak a már „megtörtént” pontokat adja ki. Eladáskor a szerver
//  órája szerinti ár számít. 5 ártick másodpercenként, legfeljebb 60 s.
// =====================================================================
import { call, shell, betControl, segmented, fitCanvas, trackPointer, loop, sfx, fmt, banner, setBalance, coinBurst } from '../core.js';

const FEE = 0.97, TICKS = 300;
const VOL = { 1: 'Alacsony', 2: 'Közepes', 3: 'Magas' };
const UP = ['Seszták felvásárolja a konkurenciát!', 'Rekordnegyedév a kasszában!', 'Új jacht – a befektetők tombolnak!', 'Állami megrendelés érkezett!'];
const DOWN = ['Botrány: eltűnt a kassza kulcsa!', 'Razzia a székházban!', 'A jacht elsüllyedt!', 'Seszták bácsi eladja a részvényeit!'];
const pct = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1).replace('.', ',') + '%';

export function mount(root) {
  const { stage, panel, hist } = shell(root);
  stage.innerHTML = `<canvas></canvas><div class="st-hud"><div class="st-tk"><b>SSZT</b><span>Seszták Holding Nyrt.</span></div><div class="st-px"><b id="stPx">1,0000</b><span id="stCh">0,0%</span></div></div><div class="st-news" id="stNews"></div>`;
  const cvs = stage.querySelector('canvas'), g = cvs.getContext('2d'), ptr = trackPointer(cvs);
  const pxEl = stage.querySelector('#stPx'), chEl = stage.querySelector('#stCh'), news = stage.querySelector('#stNews');
  let W = 0, H = 0; const stopFit = fitCanvas(cvs, (w, h) => { W = w; H = h; });

  const bet = betControl(panel, { key: 'stocks', value: 50 });
  const vol = segmented(panel, { label: 'Volatilitás', options: [[1, 'Alacsony'], [2, 'Közepes'], [3, 'Magas 📰']], value: Number(localStorage.getItem('apex-stocks-vol')) || 2, onChange: v => localStorage.setItem('apex-stocks-vol', v) });
  panel.insertAdjacentHTML('beforeend', `
    <button class="go" type="button">Vétel</button>
    <div class="st-pos" id="stPos"><span>Pozíció</span><b>–</b></div>
    <p class="note">Vegyél SSZT részvényt, és add el, amikor jónak látod. A nyeremény: tét × árfolyam (a vételkor 3% jutalék megy le). A kereskedés legfeljebb 60 másodpercig tart, utána zárás. <b>Magas</b> volatilitásnál hírek is mozgatják az árat; ha 0,02 alá esik, a cég csődbe megy.</p>`);
  const go = panel.querySelector('.go'), posEl = panel.querySelector('#stPos b');

  let pts = [1], round = null, phase = 'idle', polling = false, tip = 1, sellAt = null, newsT = 0, lastNews = 0;

  function controls() {
    const L = phase === 'live';
    bet.disable(phase !== 'idle'); vol.disable(phase !== 'idle');
    go.className = L ? 'go alt' : 'go'; go.disabled = phase === 'busy';
    if (!L) go.textContent = phase === 'busy' ? 'Pillanat…' : 'Vétel';
  }
  function showNews(up) {
    const list = up ? UP : DOWN; news.className = 'st-news show ' + (up ? 'up' : 'down');
    news.textContent = '📰 ' + list[Math.floor(Math.random() * list.length)];
    clearTimeout(newsT); newsT = setTimeout(() => news.classList.remove('show'), 3200);
    up ? sfx.win() : sfx.lose();
  }
  function addPoints(res) {
    if (!res.points?.length) return;
    const before = pts.length;
    pts.length = res.from; pts.push(...res.points.map(Number));
    for (let i = Math.max(1, before); i < pts.length; i++) {
      const r = pts[i] / (pts[i - 1] || 1);
      if (pts[i - 1] > 0 && (r >= 1.4 || r <= 0.62) && i - lastNews > 3) { lastNews = i; showNews(r > 1); }
    }
  }
  function finish(res) {
    phase = 'idle'; round = null; sellAt = res.idx;
    const p = Number(res.price);
    const title = res.state === 'bust' ? 'CSŐD!' : res.state === 'closed' ? 'Zárás' : 'Eladva';
    const profit = res.payout - (res._bet || 0);
    banner(stage, profit > 0, title, res.payout > 0 ? `${p.toFixed(4).replace('.', ',')} · ${profit >= 0 ? '+' : '−'}${fmt(Math.abs(profit))} coin` : `−${fmt(res._bet)} coin`);
    hist.add(res.state === 'bust' ? 'Csőd' : pct(p * FEE - 1), profit > 0);
    if (res.state === 'bust') sfx.boom(); else if (profit > 0) sfx.win(); else sfx.lose();
    if (res.payout > 0) { const r = cvs.getBoundingClientRect(); coinBurst({ left: r.left + W * .8, top: r.top + H * .3, width: 10, height: 10 }, res.payout); setTimeout(() => setBalance(res.balance), 650); }
    else setBalance(res.balance);
    controls();
  }
  async function poll() {
    if (polling) return; polling = true;
    const id = round?.id;
    while (round && round.id === id && phase === 'live') {
      await new Promise(r => setTimeout(r, 400));
      if (!round || round.id !== id || phase !== 'live') break;
      try {
        const res = await call('casino_stocks_poll', { p_id: id, p_from: pts.length });
        addPoints(res);
        if (res.state !== 'running') { res._bet = round.bet; finish(res); }
      } catch { break; }
    }
    polling = false;
  }
  async function buy() {
    phase = 'busy'; controls();
    try {
      const res = await call('casino_stocks_start', { p_bet: bet.get(), p_vol: vol.get() });
      round = { id: res.id, bet: bet.get() }; pts = [1]; tip = 1; sellAt = null; lastNews = 0;
      setBalance(res.balance); phase = 'live'; sfx.chip(); controls(); poll();
    } catch { phase = 'idle'; controls(); }
  }
  async function sell() {
    if (phase !== 'live') return;
    go.disabled = true;
    try {
      const res = await call('casino_stocks_sell', { p_id: round.id, p_from: pts.length });
      addPoints(res); res._bet = round.bet; finish(res);
    } catch { go.disabled = false; }
  }
  go.addEventListener('click', () => phase === 'live' ? sell() : buy());
  const onKey = e => { if (e.code === 'Space' && !e.target.closest('input')) { e.preventDefault(); if (!go.disabled) go.click(); } };
  addEventListener('keydown', onKey);

  const stopLoop = loop(dt => {
    const last = pts[pts.length - 1];
    tip += (last - tip) * Math.min(1, dt * 9);
    if (phase === 'live') {
      go.textContent = `Eladás · ${fmt(round.bet * FEE * last)}`;
      const ch = FEE * last - 1; posEl.textContent = `${fmt(round.bet)} → ${fmt(round.bet * FEE * last)} (${pct(ch)})`; posEl.className = ch >= 0 ? 'up' : 'down';
    } else if (!round) posEl.textContent = '–';
    pxEl.textContent = tip.toFixed(4).replace('.', ',');
    const ch = last - 1; chEl.textContent = pct(ch); chEl.className = ch >= 0 ? 'up' : 'down';

    g.clearRect(0, 0, W, H);
    const L = 54, R = W - 20, T = 92, B = H - 34;
    let lo = Math.min(...pts, tip), hi = Math.max(...pts, tip);
    const pad = Math.max((hi - lo) * .15, .05); lo = Math.max(0, lo - pad); hi = hi + pad;
    const X = i => L + (i / TICKS) * (R - L), Y = v => B - (v - lo) / (hi - lo) * (B - T);
    // rács
    g.font = '600 12px Outfit, sans-serif'; g.fillStyle = 'rgba(244,241,255,.45)'; g.strokeStyle = 'rgba(244,241,255,.07)'; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v.toFixed(2).replace('.', ','), L - 8, Y(v) + 4); }
    for (let s = 0; s <= 60; s += 10) { g.textAlign = 'center'; g.fillText(s + 's', X(s * 5), B + 20); }
    // vételi ár vonala (a jutalékkal együtt ennyi kell a nullszaldóhoz)
    const be = 1 / FEE;
    if (be > lo && be < hi) { g.setLineDash([5, 6]); g.strokeStyle = 'rgba(255,201,60,.55)'; g.beginPath(); g.moveTo(L, Y(be)); g.lineTo(R, Y(be)); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffc93c'; g.textAlign = 'left'; g.fillText('nullszaldó', L + 6, Y(be) - 6); }
    // árfolyam
    const n = pts.length, up = pts[n - 1] >= 1;
    const col = up ? '#3ef0c8' : '#ff5b6e';
    g.beginPath(); g.moveTo(X(0), Y(pts[0]));
    for (let i = 1; i < n - 1; i++) g.lineTo(X(i), Y(pts[i]));
    const tx = X(n - 1), ty = Y(tip);
    if (n > 1) g.lineTo(tx, ty);
    const fillPath = new Path2D(); fillPath.moveTo(X(0), B);
    for (let i = 0; i < n - 1; i++) fillPath.lineTo(X(i), Y(pts[i])); fillPath.lineTo(tx, ty); fillPath.lineTo(tx, B); fillPath.closePath();
    const gr = g.createLinearGradient(0, T, 0, B); gr.addColorStop(0, up ? 'rgba(62,240,200,.25)' : 'rgba(255,91,110,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fill(fillPath);
    g.strokeStyle = col; g.lineWidth = 2.5; g.shadowColor = col; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    if (phase === 'live') { const pg = g.createRadialGradient(tx, ty, 0, tx, ty, 18); pg.addColorStop(0, 'rgba(255,255,255,.95)'); pg.addColorStop(.35, col); pg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = pg; g.beginPath(); g.arc(tx, ty, 18, 0, 7); g.fill(); }
    if (sellAt != null && pts[sellAt] != null) { g.fillStyle = '#ffc93c'; g.beginPath(); g.arc(X(sellAt), Y(pts[sellAt]), 6, 0, 7); g.fill(); }
    // kurzor
    if (ptr.in && ptr.x > L && ptr.x < R && n > 1) {
      const i = Math.min(n - 1, Math.max(0, Math.round((ptr.x - L) / (R - L) * TICKS)));
      if (i < n) { g.setLineDash([4, 6]); g.strokeStyle = 'rgba(255,201,60,.45)'; g.beginPath(); g.moveTo(X(i), T); g.lineTo(X(i), B); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#ffc93c'; g.textAlign = 'left'; g.fillText(`${(i / 5).toFixed(1)} s · ${pts[i].toFixed(4).replace('.', ',')}`, X(i) + 8, T + 14); }
    }
    if (phase === 'idle' && !round && n <= 1) { g.textAlign = 'center'; g.font = '600 15px Outfit, sans-serif'; g.fillStyle = 'rgba(244,241,255,.55)'; g.fillText(W < 520 ? 'Válassz, majd vegyél!' : 'Válassz tétet és volatilitást, majd vegyél', (L + R) / 2, (T + B) / 2 - 20); }
  });

  (async () => {
    try {
      const res = await call('casino_stocks_current');
      if (res) {
        round = { id: res.id, bet: res.bet }; pts = []; addPoints(res); tip = pts.at(-1) || 1;
        if (res.state === 'running') { phase = 'live'; controls(); poll(); } else { res._bet = res.bet; finish(res); }
      }
    } catch {}
    controls();
  })();
  controls();
  return () => { stopLoop(); stopFit(); ptr.stop(); removeEventListener('keydown', onKey); round = null; phase = 'idle'; clearTimeout(newsT); };
}
