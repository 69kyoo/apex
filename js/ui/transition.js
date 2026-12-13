// =====================================================================
//  Filmes átmenetek Apex ⇄ Kaszinó ⇄ Csarnok között.
//  A videók Blenderben készültek (tools/blender/transition.py →
//  assets/fx/tr-<honnan>-<hova>.webm/.mp4). Klasszikus (nem modul)
//  script a <head>-ben, hogy az érkező oldalon a „villanás" már az
//  első képkocka előtt ott legyen.
//  • Kattintásra lejátssza a megfelelő klipet, a végén átnavigál
//  • Az új oldal a klip utolsó színéből (fényvillanás) úszik be
//  • Bármely gomb / kattintás: átugrás. Kikapcsolható (beállítások),
//    és „csökkentett mozgás" rendszerbeállításnál nem fut.
// =====================================================================
(function () {
  var WORLD = { 'app.html': 'apex', 'casino.html': 'casino', 'hangout.html': 'hall' };
  var FLASH = { apex: '#e9e2ff', casino: '#fff1cc', hall: '#eefff4' };
  var NAME = { apex: 'Apex', casino: 'Kaszinó', hall: 'Csarnok' };
  var KEY = 'apex-tr';
  function page(u) { try { var p = new URL(u, location.href); return p.origin === location.origin ? p.pathname.split('/').pop() || 'index.html' : null; } catch (e) { return null; } }
  var here = WORLD[page(location.href)];
  function enabled() {
    try { if (localStorage.getItem('apex-fx-transitions') === 'off') return false; } catch (e) { /* privát mód */ }
    return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // ------------------------------------------------------------ érkezés: villanásból beúszás
  var arrive = null;
  try { arrive = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) { arrive = null; }
  if (arrive && here && arrive.to === here && Date.now() - arrive.t < 8000) {
    var css = document.createElement('style');
    css.textContent = '.tr-in{position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:radial-gradient(circle at 50% 45%,#fff 0,' + FLASH[here] + ' 38%,' + FLASH[here] + ' 100%);opacity:1;transition:opacity .85s cubic-bezier(.2,.7,.2,1),transform 1.1s cubic-bezier(.2,.7,.2,1)}'
      + '.tr-in.out{opacity:0;transform:scale(1.08)}'
      + '.tr-in b{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 clamp(28px,6vw,64px)/1 "Outfit","Segoe UI",sans-serif;letter-spacing:.12em;color:rgba(40,20,60,.55);text-transform:uppercase}';
    document.head.appendChild(css);
    var ov = document.createElement('div'); ov.className = 'tr-in'; ov.innerHTML = '<b>' + NAME[here] + '</b>';
    document.documentElement.appendChild(ov);
    var gone = false;
    var fade = function () { if (gone) return; gone = true; requestAnimationFrame(function () { ov.classList.add('out'); setTimeout(function () { ov.remove(); css.remove(); }, 1200); }); };
    addEventListener('load', function () { setTimeout(fade, 120); });
    setTimeout(fade, 2600);   // ha a betöltés soká tartana, akkor is eltűnik
  }

  // ------------------------------------------------------------ indulás
  var busy = false;
  function go(url) {
    var to = WORLD[page(url)];
    if (!here || !to || to === here || !enabled() || busy) { location.href = url; return; }
    busy = true;
    var src = 'assets/fx/tr-' + here + '-' + to;
    var wrap = document.createElement('div');
    wrap.setAttribute('role', 'presentation');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#05030c;opacity:0;transition:opacity .18s;cursor:pointer;overflow:hidden';
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
    v.innerHTML = '<source src="' + src + '.webm" type="video/webm"><source src="' + src + '.mp4" type="video/mp4">';
    var hint = document.createElement('div');
    hint.textContent = 'Kattints az átugráshoz';
    hint.style.cssText = 'position:absolute;right:18px;bottom:16px;font:600 12px/1 "Plus Jakarta Sans","Segoe UI",sans-serif;color:rgba(255,255,255,.55);letter-spacing:.04em';
    wrap.appendChild(v); wrap.appendChild(hint); document.body.appendChild(wrap);
    try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { /* nincs */ }
    var done = false;
    var finish = function () {
      if (done) return; done = true;
      try { sessionStorage.setItem(KEY, JSON.stringify({ to: to, t: Date.now() })); } catch (e) { /* privát mód */ }
      wrap.style.transition = 'background .2s'; wrap.style.background = FLASH[to];
      location.href = url;
    };
    v.addEventListener('ended', finish);
    v.addEventListener('timeupdate', function () { if (v.duration && v.currentTime > v.duration - .08) finish(); });
    v.addEventListener('error', finish, true);
    wrap.addEventListener('click', finish);
    addEventListener('keydown', function k(e) { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { removeEventListener('keydown', k, true); finish(); } }, true);
    requestAnimationFrame(function () { wrap.style.opacity = '1'; });
    // ha a videó 1,5 mp alatt sem indul el (lassú net), nem várakoztatunk
    var started = false;
    v.addEventListener('playing', function () { started = true; });
    setTimeout(function () { if (!started) finish(); }, 1500);
    setTimeout(finish, 6000);
    var p = v.play(); if (p && p.catch) p.catch(finish);
  }
  window.apexGo = go;

  // ------------------------------------------------------------ linkek elfogása + előtöltés
  var warmed = {};
  function warm(url) {
    var to = WORLD[page(url)]; if (!here || !to || to === here || warmed[to]) return; warmed[to] = 1;
    var l = document.createElement('link'); l.rel = 'prefetch'; l.as = 'video';
    l.href = 'assets/fx/tr-' + here + '-' + to + (document.createElement('video').canPlayType('video/webm') ? '.webm' : '.mp4');
    document.head.appendChild(l);
  }
  function linkOf(e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return null;
    return a;
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = linkOf(e); if (!a) return;
    var to = WORLD[page(a.href)]; if (!to || to === here || !here) return;
    e.preventDefault(); go(a.href);
  });
  document.addEventListener('pointerover', function (e) { var a = linkOf(e); if (a) warm(a.href); }, { passive: true });
  document.addEventListener('focusin', function (e) { var a = linkOf(e); if (a) warm(a.href); });
})();
