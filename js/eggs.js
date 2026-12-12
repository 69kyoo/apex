// =====================================================================
//  Titkok, értesítések, konfetti, hangok — közös a belépő és az app oldalon
// =====================================================================
export const SECRETS = {
  konami:    { title: 'Régi motoros',        hint: 'Egy klasszikus billentyűsor…' },
  smoke:     { title: 'Varázsfüst',          hint: 'Egy kondenzátor nem bírja a duplázást.' },
  game:      { title: 'Rövidzár',            hint: 'Van egy játék elrejtve. Keresd a reflow-t.' },
  router:    { title: 'Útvonaltervező',      hint: 'Érj el 200 pontot a játékban.' },
  coffee:    { title: 'Koffeinfüggő',        hint: 'A műszak üzemanyaga egy perjel mögött lapul.' },
  party:     { title: 'Bulimód',             hint: 'Néha ünnepelni kell. Egy paranccsal.' },
  answer:    { title: 'A válasz',            hint: 'Keress rá az élet, a világmindenség meg minden kérdésére.' },
  dizzy:     { title: 'Szédülés',            hint: 'Forgasd a rajzot, amíg bírod.' },
  hacker:    { title: 'Leet',                hint: 'Egy bizonyos négyjegyű szám a keresőben.' },
  xray:      { title: 'Röntgenszem',         hint: 'A logó többet tud, ha nem hagyod békén.' },
  overclock: { title: 'Túlhajtás',           hint: 'A belépőkártya bal felső sarkában van egy pötty.' },
  night:     { title: 'Éjszakás',            hint: 'Írd be valahol (nem mezőbe): nightshift' },
  yard:      { title: 'Udvari séta',         hint: 'Az üzem mögött van egy udvar. Egy perjel vezet oda.' },
  yard3d:    { title: 'Új dimenzió',         hint: 'Az udvarnak van egy harmadik dimenziója is. Gépeld be: apex3d' },
  spark:     { title: 'Elektronvihar',       hint: 'Egy szó, ami a páka hegyén pattog. Gépeld be bárhol (nem mezőbe).' },
  warp:      { title: 'Hiperugrás',          hint: 'A nagyítás értéke nem csak kijelző. Kattints rá, gyorsan, többször.' },
  falsecall: { title: 'Hamis riasztás',      hint: 'A 3D vizsgálat (⋮ menü, vagy gépeld be: aoi) végén valami zavarja a gépet. Nézd meg közelebbről.' },
};
const KEY = 'apex-secrets';
export const found = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function unlock(id) {
  const f = found();
  if (f[id] || !SECRETS[id]) return false;
  f[id] = Date.now();
  localStorage.setItem(KEY, JSON.stringify(f));
  const n = Object.keys(f).length, total = Object.keys(SECRETS).length;
  chime([660, 880, 1320]);
  toast(`🔓 Titok feloldva: <b>${SECRETS[id].title}</b> <span style="opacity:.65">(${n}/${total})</span>`, 4200, 'secret');
  return true;
}

// ---------- toast ----------
let host;
export function toast(html, ms = 3200, kind = '') {
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
    const st = document.createElement('style');
    st.textContent = `
      .toasts{position:fixed;z-index:9999;right:18px;bottom:18px;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none}
      .toast{pointer-events:auto;max-width:360px;padding:11px 15px;border-radius:6px;background:#10261d;color:#eef3ec;
        font:500 13.5px/1.4 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 12px 30px -8px rgba(0,0,0,.45);
        border-left:3px solid #4caf6e;animation:tin .45s cubic-bezier(.2,.9,.3,1.2)}
      .toast.secret{border-left-color:#e3a15e;background:linear-gradient(135deg,#1b2a22,#2b2416)}
      .toast.err{border-left-color:#ff6b5b}
      .toast.out{animation:tout .3s ease forwards}
      @keyframes tin{from{opacity:0;transform:translateY(14px) scale(.96)}}
      @keyframes tout{to{opacity:0;transform:translateX(30px)}}`;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = html;
  host.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
}

// ---------- hang ----------
let ac;
export function chime(freqs = [880], dur = .09, type = 'triangle', vol = .05) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    freqs.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * dur;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur * 1.8);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur * 2);
    });
  } catch { /* hang nélkül is megy */ }
}

// ---------- konfetti (forrasztott alkatrészek esnek) ----------
export function confetti(n = 140) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  Object.assign(c.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9998 });
  document.body.appendChild(c);
  const W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = ['#2fe6f0', '#34d058', '#ff4d4d', '#f2994a', '#e3a15e', '#ffffff'];
  const ps = Array.from({ length: n }, () => ({
    x: W / 2 + (Math.random() - .5) * 200, y: H * .35, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4,
    r: Math.random() * 6.28, vr: (Math.random() - .5) * .3, w: 6 + Math.random() * 8, h: 3 + Math.random() * 4,
    c: cols[Math.floor(Math.random() * cols.length)], chip: Math.random() < .3,
  }));
  let f = 0;
  (function tick() {
    g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r);
      if (p.chip) { g.fillStyle = '#1a1a1a'; g.fillRect(-p.w / 2, -p.h, p.w, p.h * 2); g.fillStyle = '#c9ccd1'; g.fillRect(-p.w / 2 - 2, -p.h, 2, p.h * 2); g.fillRect(p.w / 2, -p.h, 2, p.h * 2); }
      else { g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      g.restore();
    }
    if (++f < 220) requestAnimationFrame(tick); else c.remove();
  })();
}

// ---------- billentyű-figyelő (Konami + beírt szavak) ----------
export function keyWatcher(map) {
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let seq = [], typed = '';
  addEventListener('keydown', e => {
    const t = e.target;
    if (t.closest && t.closest('input,textarea,select,[contenteditable]')) return;
    seq.push(e.key.length === 1 ? e.key.toLowerCase() : e.key); seq = seq.slice(-KONAMI.length);
    if (seq.join() === KONAMI.join()) { seq = []; map.konami?.(); }
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-20);
      for (const w in map) if (w !== 'konami' && typed.endsWith(w)) { typed = ''; map[w](); }
    }
  });
}

// Fejlesztőknek a konzolban
export function consoleHello() {
  console.log('%c  ▄▀█ █▀█ █▀▀ ▀▄▀\n  █▀█ █▀▀ ██▄ █ █', 'color:#e3a15e;font:700 14px monospace');
  console.log('%cKíváncsi vagy? Ez tetszik. Psszt: ↑ ↑ ↓ ↓ ← → ← → B A', 'color:#5bf0e0;font:12px sans-serif');
}
