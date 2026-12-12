// =====================================================================
//  CLAUDE HASZNÁLAT-MONITOR (kaszinó lobbi)
//  Részecskékből álló, élő, 3D-ben forgó „szikra-lény” (saját, eredeti
//  rajz: meleg szikra sugarakkal, apró szemekkel), mellette a VALÓDI
//  használati adatok a claude-usage Edge Functionből (Anthropic Admin API).
//  Ha nincs elérhető adat, ezt egyértelműen kiírja – soha nem talál ki számot.
// =====================================================================
import { api } from '../backend.js';
import { countUp, reduced, esc, fmtN, burst } from '../ui/fx.js';
import * as S from './settings.js';

const fmtTok = n => n >= 1e9 ? (n / 1e9).toLocaleString('hu-HU', { maximumFractionDigits: 2 }) + ' Mrd' : n >= 1e6 ? (n / 1e6).toLocaleString('hu-HU', { maximumFractionDigits: 2 }) + ' M' : n >= 1e4 ? Math.round(n / 1e3).toLocaleString('hu-HU') + ' e' : fmtN(n);
const usd = n => '$' + Number(n || 0).toLocaleString('hu-HU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = iso => new Date(iso).toLocaleString('hu-HU', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// ---------------------------------------------------------------- részecske-lény
function creature(canvas) {
  const g = canvas.getContext('2d');
  let W = 0, H = 0, d = 1, raf = 0, on = true, mood = 'load', energy = .3, tilt = { x: 0, y: 0, tx: 0, ty: 0 }, ptr = { x: -1e4, y: -1e4 };
  const P = [];
  const N = innerWidth < 700 ? 340 : 620;
  // test: középső mag + 11 lekerekített sugár, különböző hosszal (nem szabályos csillag)
  const RAYS = 11, lens = Array.from({ length: RAYS }, (_, i) => .62 + .38 * ((i * 7) % 5) / 4);
  for (let i = 0; i < N; i++) {
    let x, y, z, kind;
    if (i < N * .32) { // mag: gömb
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.cbrt(Math.random()) * .34;
      x = Math.sqrt(1 - u * u) * Math.cos(th) * r; y = Math.sqrt(1 - u * u) * Math.sin(th) * r; z = u * r; kind = 0;
    } else { // sugarak
      const k = i % RAYS, a = k / RAYS * Math.PI * 2 + .12, t = Math.pow(Math.random(), .8), L = .3 + t * .62 * lens[k], w = (1 - t) * .07 + .015;
      x = Math.cos(a) * L + (Math.random() - .5) * w; y = Math.sin(a) * L + (Math.random() - .5) * w; z = (Math.random() - .5) * w * 1.6; kind = 1 + t;
    }
    P.push({ x, y, z, hx: x, hy: y, hz: z, vx: 0, vy: 0, kind, ph: Math.random() * 6.28, s: .7 + Math.random() * 1.1 });
  }
  const eyes = [[-.1, -.04], [.1, -.04]];
  function size() { d = Math.min(2, devicePixelRatio || 1); const r = canvas.getBoundingClientRect(); W = canvas.width = Math.max(10, r.width * d); H = canvas.height = Math.max(10, r.height * d); }
  size();
  const ro = new ResizeObserver(size); ro.observe(canvas);
  canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); ptr.x = (e.clientX - r.left) * d; ptr.y = (e.clientY - r.top) * d; tilt.tx = ((e.clientX - r.left) / r.width - .5) * .9; tilt.ty = ((e.clientY - r.top) / r.height - .5) * .7; });
  canvas.addEventListener('pointerleave', () => { ptr.x = ptr.y = -1e4; tilt.tx = tilt.ty = 0; });
  canvas.addEventListener('click', () => { energy = 1.4; for (const p of P) { p.vx += (Math.random() - .5) * .06; p.vy += (Math.random() - .5) * .06; } });
  let blink = 0, nextBlink = 2400, t0 = performance.now();
  function frame(now) {
    if (!on) return;
    const t = (now - t0) / 1000, sc = Math.min(W, H) * .44, cx = W / 2, cy = H / 2;
    tilt.x += (tilt.tx - tilt.x) * .06; tilt.y += (tilt.ty - tilt.y) * .06;
    energy += ((mood === 'load' ? .9 : mood === 'sad' ? .15 : .45) - energy) * .02;
    // csak himbálózik (nem fordul háttal), így az arca mindig látszik
    const rotY = Math.sin(t * (.35 + energy * .3)) * .55 + tilt.x, rotX = -.2 + tilt.y + Math.sin(t * .6) * .08;
    const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(rotX), sX = Math.sin(rotX);
    const breathe = 1 + Math.sin(t * 1.8) * .035 * (1 + energy);
    g.clearRect(0, 0, W, H);
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, sc * 1.1);
    glow.addColorStop(0, mood === 'sad' ? 'rgba(140,120,110,.22)' : 'rgba(255,140,90,.28)'); glow.addColorStop(1, 'rgba(255,140,90,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (const p of P) {
      // rugó vissza az alakzatba + kurzor taszítás
      const wob = Math.sin(t * 2 + p.ph) * .012 * (1 + energy * 2) * (p.kind > 1 ? p.kind : 1);
      let x = p.hx * breathe + p.vx, y = p.hy * breathe + p.vy, z = p.hz + wob;
      if (mood === 'load') { const a = t * 1.6 + p.ph, k = .08 * energy; x += Math.cos(a) * k * (p.kind ? 1 : .3); y += Math.sin(a) * k * (p.kind ? 1 : .3); }
      const x1 = x * cY + z * sY, z1 = -x * sY + z * cY, y1 = y * cX - z1 * sX, z2 = y * sX + z1 * cX;
      const per = 1.8 / (1.8 + z2), sx = cx + x1 * sc * per, sy = cy + y1 * sc * per;
      const dx = sx - ptr.x, dy = sy - ptr.y, dd = dx * dx + dy * dy, R = (60 * d) ** 2;
      if (dd < R) { const f = (1 - dd / R) * .012; p.vx += dx / Math.sqrt(dd + 1) * f; p.vy += dy / Math.sqrt(dd + 1) * f; }
      p.vx *= .9; p.vy *= .9;
      const hot = p.kind === 0 ? 1 : Math.max(0, 1.3 - p.kind * .5);
      const a = (.35 + .65 * per * .6) * (mood === 'sad' ? .55 : 1);
      g.fillStyle = p.kind === 0 ? `rgba(255,${190 + hot * 40 | 0},${150 + hot * 60 | 0},${a})` : `rgba(255,${120 + hot * 60 | 0},${70 + hot * 40 | 0},${a})`;
      const s = p.s * d * per * (p.kind === 0 ? 1.2 : 1);
      g.fillRect(sx - s / 2, sy - s / 2, s, s);
    }
    g.globalCompositeOperation = 'source-over';
    // szemek (pislog) – az arc a forgással együtt mozdul
    nextBlink -= 16; if (nextBlink < 0) { blink = 1; nextBlink = 2600 + Math.random() * 3200; }
    blink = Math.max(0, blink - .12);
    if (Math.cos(rotY) > -.2) for (const [ex, ey] of eyes) {
      const x1 = ex * cY + .3 * sY, z1 = -ex * sY + .3 * cY, y1 = ey * cX - z1 * sX, per = 1.8 / (1.8 + (ey * sX + z1 * cX));
      const sx = cx + x1 * sc * per, sy = cy + y1 * sc * per, open = mood === 'sad' ? .35 : 1 - Math.sin(blink * Math.PI);
      g.fillStyle = 'rgba(60,24,14,.92)'; g.beginPath(); g.ellipse(sx, sy, 3.2 * d * per, Math.max(.6, 4.6 * open) * d * per, 0, 0, Math.PI * 2); g.fill();
      if (open > .5) { g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(sx + 1.1 * d, sy - 1.4 * d, 1.1 * d, 0, Math.PI * 2); g.fill(); }
    }
    raf = requestAnimationFrame(frame);
  }
  const animate = () => !reduced() && S.get('motion') !== 'off';
  if (animate()) raf = requestAnimationFrame(frame); else { on = true; frame(performance.now()); on = false; }
  return {
    mood(m) { mood = m; if (!animate()) { on = true; frame(performance.now()); on = false; } },
    stop() { on = false; cancelAnimationFrame(raf); ro.disconnect(); },
  };
}

// ---------------------------------------------------------------- panel
export function mountClaudeMonitor(host) {
  if (!host || !S.get('claude')) { host?.remove?.(); return () => {}; }
  host.innerHTML = `<div class="cm">
    <div class="cm-art"><canvas aria-hidden="true"></canvas><svg class="cm-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" class="bg"/><circle cx="50" cy="50" r="46" class="fg" pathLength="100"/></svg><span class="cm-pct" hidden></span></div>
    <div class="cm-info">
      <header><b>Claude használat</b><span class="cm-badge" id="cmBadge">Betöltés…</span><button type="button" class="cm-ref" title="Frissítés" aria-label="Frissítés">↻</button></header>
      <div class="cm-body" id="cmBody"><div class="cm-sk"></div><div class="cm-sk s"></div><div class="cm-sk"></div></div>
    </div></div>`;
  const art = creature(host.querySelector('canvas'));
  const body = host.querySelector('#cmBody'), badge = host.querySelector('#cmBadge'), ring = host.querySelector('.cm-ring .fg'), pct = host.querySelector('.cm-pct');
  let timer = 0, alive = true;
  const setRing = (k, label) => { ring.style.strokeDasharray = `${Math.max(0, Math.min(100, k))} 100`; pct.hidden = label == null; if (label != null) pct.textContent = label; };
  setRing(0);

  function state(kind, title, text) {
    art.mood(kind === 'error' ? 'sad' : 'idle');
    badge.className = 'cm-badge ' + kind; badge.textContent = title; setRing(0);
    body.innerHTML = `<p class="cm-note">${text}</p>`;
  }
  async function load(force = false) {
    art.mood('load'); badge.className = 'cm-badge'; badge.textContent = 'Frissítés…';
    host.querySelector('.cm-ref').classList.add('spin');
    try {
      const r = await api.edge('claude-usage' + (force ? '?force=1' : ''));
      if (!alive) return;
      if (r.demo) return state('na', 'Nem elérhető', 'Demó módban nincs valódi Claude-használati adat, ezért nem mutatunk számot.');
      if (r.configured === false) return state('na', 'Nincs beállítva', 'A szerveren még nincs Anthropic Admin API kulcs. Az admin így kapcsolhatja be: <code>supabase secrets set ANTHROPIC_ADMIN_KEY=…</code>, majd <code>supabase functions deploy claude-usage</code>.');
      paint(r);
    } catch (err) {
      if (!alive) return;
      if (err.status === 403) state('lock', 'Csak adminnak', 'A szervezet Claude-használata privát adat, ezt most csak az adminisztrátor látja.');
      else if (err.status === 404 || /failed to fetch|404/i.test(err.message)) state('na', 'Nincs telepítve', 'A <code>claude-usage</code> Edge Function még nincs telepítve a Supabase projektben.');
      else if (err.data?.error === 'invalid_admin_key') state('error', 'Hibás kulcs', 'Az Anthropic nem fogadta el az Admin API kulcsot. Ellenőrizd a titkot a Supabase-ben.');
      else state('error', 'Hiba', 'Most nem sikerült elérni az adatforrást. ' + esc(err.message || ''));
    } finally { host.querySelector('.cm-ref')?.classList.remove('spin'); }
  }
  function paint(r) {
    art.mood('idle');
    badge.className = 'cm-badge real'; badge.textContent = r.cached ? 'Valódi adat · gyorsítótár' : 'Valódi adat';
    badge.title = `Forrás: Anthropic Admin API · lekérve: ${dt(r.fetched_at)}`;
    const b = r.budget, monthK = (Date.now() - new Date(r.period.start)) / (new Date(r.period.reset_at) - new Date(r.period.start)) * 100;
    if (b) setRing(b.pct, Math.round(b.pct) + '%'); else setRing(monthK, null);
    const max = Math.max(1, ...r.days.map(x => x.tokens));
    body.innerHTML = `
      <div class="cm-stats">
        <div><small>Ebben a hónapban</small><b data-c="tok">0</b><em>token</em></div>
        <div><small>Ma</small><b data-c="today">0</b><em>token</em></div>
        <div><small>Költség (hónap)</small><b>${r.cost ? usd(r.cost.usd) : '–'}</b><em>${r.cost ? 'USD' : 'nem elérhető'}</em></div>
      </div>
      ${b ? `<div class="cm-bud"><div class="cm-bar"><i style="--w:${b.pct}%"></i></div><span><b>${usd(b.remaining_usd)}</b> maradt a <b>${usd(b.usd)}</b> havi keretből</span><small class="cm-tag">Saját beállított keret – nem az Anthropic által megszabott limit</small></div>` : `<div class="cm-bud"><div class="cm-bar time"><i style="--w:${monthK.toFixed(1)}%"></i></div><span>A hónap ${Math.round(monthK)}%-a telt el</span><small class="cm-tag">Nincs beállított keret, ezért „maradék” sem jelenik meg.</small></div>`}
      <div class="cm-spark" aria-label="Napi tokenhasználat">${r.days.map(x => `<i style="--h:${(x.tokens / max * 100).toFixed(1)}%" title="${x.day}: ${fmtTok(x.tokens)} token${x.cost_usd ? ' · ' + usd(x.cost_usd) : ''}"></i>`).join('')}</div>
      <ul class="cm-models">${r.models.slice(0, 3).map(m => `<li><span>${esc(m.model)}</span><b>${fmtTok(m.total)}</b></li>`).join('')}</ul>
      <p class="cm-foot">Nullázódik: <b>${dt(r.period.reset_at)}</b> (havi elszámolás, UTC). A claude.ai előfizetés üzenet-keretére nincs nyilvános API, ezért az nem jelenik meg.</p>`;
    countUp(body.querySelector('[data-c=tok]'), r.tokens.total, { from: 0, fmt: n => fmtTok(n) });
    countUp(body.querySelector('[data-c=today]'), r.today.total, { from: 0, fmt: n => fmtTok(n) });
  }
  host.querySelector('.cm-ref').onclick = e => { burst(e.currentTarget, undefined, { count: 10, shape: 'spark', colors: ['#ff9a5c', '#ffd2b0'] }); load(true); };
  load();
  timer = setInterval(() => { if (document.visibilityState === 'visible' && host.isConnected) load(); else if (!host.isConnected) stop(); }, 5 * 60 * 1000);
  const stop = () => { alive = false; clearInterval(timer); art.stop(); };
  return stop;
}
