// Időlassítás felvételhez: az oldal K-szor lassabban él (JS-idő, időzítők, rAF, CSS/WAAPI, SMIL),
// a felvett kockák időbélyegét utána K-val összenyomjuk. Így a nehéz oldalak (canvas háttér,
// 3× pixelsűrűség) is sima, 30 fps-es klipet adnak, akkor is, ha a böngésző valós időben csak
// 6–15 kockát tud lekódolni másodpercenként. Az oldal kódja nem változik: ez egy init script.
export function timewarpScript(K) {
  return `(() => {
  const K = ${Number(K)};
  if (!(K > 1) || window.__tw) return;
  window.__tw = K;
  const rp = performance.now.bind(performance), base = rp();
  const vnow = () => base + (rp() - base) / K;
  performance.now = vnow;
  const RD = Date, rdnow = RD.now.bind(RD), dbase = rdnow();
  const vdnow = () => Math.floor(dbase + (rdnow() - dbase) / K);
  function VDate(...a) { if (!new.target) return new RD(vdnow()).toString(); return a.length ? new RD(...a) : new RD(vdnow()); }
  VDate.prototype = RD.prototype; VDate.now = vdnow; VDate.parse = RD.parse; VDate.UTC = RD.UTC;
  window.Date = VDate;
  const st = window.setTimeout, si = window.setInterval;
  window.setTimeout = function (fn, d, ...a) { return st.call(window, fn, (Number(d) || 0) * K, ...a); };
  window.setInterval = function (fn, d, ...a) { return si.call(window, fn, Math.max(1, Number(d) || 0) * K, ...a); };
  // rAF: csak minden K-adik valódi képkockán fut (különben a képkockánként léptetett animációk K-szor gyorsabbak lennének)
  const raf = window.requestAnimationFrame.bind(window);
  let q = new Map(), id = 0, acc = 0, loop = false;
  const pump = ts => {
    acc += 1;
    if (acc >= K) {
      acc -= K;
      const cbs = q; q = new Map();
      const v = vnow(); // a hívás pillanatánál nem korábbi (különben a (now - t0) negatív lenne)
      for (const cb of cbs.values()) { try { cb(v); } catch (e) { st(() => { throw e; }); } }
    }
    if (q.size) raf(pump); else loop = false;
  };
  window.requestAnimationFrame = cb => { const i = ++id; q.set(i, cb); if (!loop) { loop = true; raf(pump); } return i; };
  window.cancelAnimationFrame = i => { q.delete(i); };
  // SMIL (<animate> az SVG-kben): kézzel léptetjük a virtuális órához
  const smil = new WeakMap();
  const smilLoop = () => {
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.ownerSVGElement || !svg.querySelector('animate,animateTransform,animateMotion,set')) continue;
      let s = smil.get(svg);
      if (!s) { s = { t0: vnow() - svg.getCurrentTime() * 1000 }; smil.set(svg, s); svg.pauseAnimations(); }
      svg.setCurrentTime((vnow() - s.t0) / 1000);
    }
    raf(smilLoop);
  };
  raf(smilLoop);
  // sima görgetés (scrollIntoView/scrollTo behavior:'smooth'): a böngésző valós időben görgetne
  const smooth = (el, getTarget) => {
    const from = { x: el === window ? scrollX : el.scrollLeft, y: el === window ? scrollY : el.scrollTop };
    const to = getTarget(), t0 = vnow(), dur = 450;
    const step = () => {
      const k = Math.min(1, (vnow() - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e;
      if (el === window) origScrollTo.call(window, { left: x, top: y, behavior: 'instant' }); else { el.scrollLeft = x; el.scrollTop = y; }
      if (k < 1) raf(step);
    };
    raf(step);
  };
  const origScrollTo = window.scrollTo, origSIV = Element.prototype.scrollIntoView;
  window.scrollTo = function (a, b) {
    if (a && typeof a === 'object' && a.behavior === 'smooth') return smooth(window, () => ({ x: a.left ?? scrollX, y: a.top ?? scrollY }));
    return origScrollTo.apply(window, arguments);
  };
  Element.prototype.scrollIntoView = function (o) {
    if (!o || typeof o !== 'object' || o.behavior !== 'smooth') return origSIV.apply(this, arguments);
    // a cél helyzetét azonnali görgetéssel mérjük meg, aztán visszaállunk és animálunk
    const scrollers = []; let p = this.parentElement;
    while (p) { if (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth) scrollers.push(p); p = p.parentElement; }
    const before = scrollers.map(s => ({ s, x: s.scrollLeft, y: s.scrollTop })), wx = scrollX, wy = scrollY;
    origSIV.call(this, { ...o, behavior: 'instant' });
    const after = scrollers.map(s => ({ s, x: s.scrollLeft, y: s.scrollTop })), ax = scrollX, ay = scrollY;
    before.forEach(b => { b.s.scrollLeft = b.x; b.s.scrollTop = b.y; }); origScrollTo.call(window, { left: wx, top: wy, behavior: 'instant' });
    after.forEach(a => smooth(a.s, () => ({ x: a.x, y: a.y })));
    if (ax !== wx || ay !== wy) smooth(window, () => ({ x: ax, y: ay }));
  };
})();`;
}
