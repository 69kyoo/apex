// =====================================================================
//  BEMUTATÓ — első belépéskor egy rövid, átugorható „így működik" túra
//  az Apexben, a Kaszinóban és a Csarnokban. Oldalanként egyszer jelenik
//  meg (localStorage 'apex-intro-<oldal>'); később a window.apexIntro()
//  hívással (pl. a csarnok súgójából) újranézhető.
// =====================================================================
(() => {
  const PAGE = { 'app.html': 'apex', 'casino.html': 'casino', 'hangout.html': 'hall' }[location.pathname.split('/').pop() || 'app.html'];
  if (!PAGE) return;
  const KEY = 'apex-intro-' + PAGE;

  const TOURS = {
    apex: { color: '#7c5cff', title: 'Üdv az Apexben!', steps: [
      ['🏭', 'Mi az Apex?', 'A csapat közös felülete: <b>munkautasítások</b>, <b>MVR gépellenőrzési jegyzőkönyvek</b>, csapatchat és privát üzenetek egy helyen.'],
      ['🔎', 'Keresés', 'Fent a keresőbe írd be a cikkszámot vagy a gép nevét, és máris ott a hozzá tartozó utasítás vagy jegyzőkönyv.'],
      ['💬', 'Chat', 'Jobb oldalt a <b>csapatchat</b>: üzenet, kép, reakció. A borítékra kattintva privátban is írhatsz bárkinek.'],
      ['⭐', 'Szintek és coin', 'Aktivitással XP-t és <b>coint</b> gyűjtesz. A coin a kaszinóban, a 3D avatar boltban és a csarnokban költhető el.'],
      ['🎰', 'Kaszinó', 'Menü → <b>Kaszinó</b>: rulett, blackjack, Upgrader, <b>Coinflip</b> és <b>Case Battle</b>. Csak játékpénzzel, valódi pénz nincs benne.'],
      ['🎄', 'Csarnok', 'Menü → <b>Csarnok</b>: közös 3D tér, ahol a kollégákkal sétálhatsz, cserélhetsz, táncolhatsz, és hátul az <b>ARÉNÁBAN</b> össze is mérhetitek az ügyességeteket.'],
    ] },
    casino: { color: '#ffc93c', title: 'Üdv a Közös Kasziban!', steps: [
      ['🪙', 'Játékpénz', 'Itt minden coinban megy — ezt az Apexben gyűjtöd. <b>Valódi pénz nincs</b>, és nem is lehet kivenni.'],
      ['🎁', 'Tárgyak', 'Nyerhetsz kiegészítőket és fegyver-skineket. Ezek a <b>leltáradba</b> kerülnek: viselheted, cserélheted, vagy feltehetsz velük.'],
      ['🪙', 'Coinflip', 'Válassz <b>fejet vagy írást</b> egy igazi 100 forintoson. Coint és tárgyat is feltehetsz; aki beszáll, ugyanannyit tesz. A győztes mindent visz.'],
      ['⚔️', 'Case Battle', 'Rakj össze köröket ládákból, és nyissatok egymás ellen. A belépő a ládák ára. <b>Aki összesen többet nyit, minden tárgyat visz.</b>'],
      ['🎯', 'Upgrader', 'Tegyél fel tárgyakat egy értékesebbért. Minél nagyobb az ugrás, annál kisebb az esély — a kör mutatja.'],
      ['🧠', 'Okosan', 'A ház mindig nyer egy kicsit hosszú távon. Játssz kedvtelésből, és nézd meg a statisztikádat a profilodban.'],
    ] },
    hall: { color: '#3ef0c8', title: 'Üdv a Csarnokban!', steps: [
      ['🖱️', 'Irányítás', 'Kattints a képre, és egérrel nézel körbe. <b>W A S D</b> mozgás, <b>Szóköz</b> ugrás, <b>Ctrl</b> guggolás, <b>Shift</b> séta.'],
      ['🐰', 'CS-mozgás', 'Igazi Source-fizika: landoláskor azonnal ugorj újra (a görgővel a legkönnyebb), és levegőben oldalra lépve, egérrel fordulva gyorsulsz — ez a <b>bunnyhop</b>.'],
      ['🤝', 'Közösség', '<b>T</b> chat, <b>B</b> emote-kerék, <b>E</b> csere a melletted állóval, <b>Tab</b> a jelenlévők listája.'],
      ['⚔️', 'Aréna', 'Hátul jobbra, a piros-arany vonalon belül harci zóna van: <b>1</b> AWP, <b>2</b> pisztoly, <b>3</b> kés, bal klikk lövés, jobb klikk távcső. Ha kiesel, 5 mp múlva újraéledsz.'],
      ['🔪', 'Skinek', 'A ládákból nyert kés-, pisztoly- és AWP-skineket az <b>O</b> gombbal nyíló beállítások <b>Fegyverek</b> fülén választhatod ki — mások is látják.'],
      ['⚙️', 'Beállítások', 'CS2-szerű beállítások: billentyűk, grafika, HUD, <b>célkereszt</b> (megosztókóddal), viewmodel és hang. Az <b>O</b> gomb vagy a ⚙ gomb nyitja.'],
    ] },
  };

  const css = `
  .ai{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:16px;background:rgba(6,4,16,.66);backdrop-filter:blur(10px);font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#f4f1ff;animation:aiIn .35s ease-out}
  @keyframes aiIn{from{opacity:0}}
  .ai-box{position:relative;width:min(560px,100%);border-radius:28px;overflow:hidden;background:linear-gradient(165deg,#241640,#0f0a24);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--c) 55%,transparent),0 40px 120px rgba(0,0,0,.7);animation:aiPop .5s cubic-bezier(.2,1.35,.4,1)}
  @keyframes aiPop{from{transform:translateY(24px) scale(.94);opacity:0}}
  .ai-art{position:relative;height:210px;display:grid;place-items:center;overflow:hidden;background:radial-gradient(60% 80% at 50% 70%,color-mix(in srgb,var(--c) 45%,transparent),transparent 70%),radial-gradient(40% 50% at 15% 20%,rgba(232,52,78,.3),transparent),radial-gradient(40% 50% at 85% 25%,rgba(31,164,99,.3),transparent)}
  .ai-art::after{content:"";position:absolute;left:0;right:0;bottom:0;height:50px;background:linear-gradient(transparent,#1c1236)}
  .ai-emo{font-size:104px;line-height:1;filter:drop-shadow(0 14px 30px rgba(0,0,0,.5));animation:aiEmo .6s cubic-bezier(.2,1.6,.4,1),aiFloat 3.2s 0.6s ease-in-out infinite}
  @keyframes aiEmo{from{transform:scale(.3) rotate(-25deg);opacity:0}}
  @keyframes aiFloat{50%{transform:translateY(-10px) rotate(4deg)}}
  .ai-flake{position:absolute;top:-10px;color:#fff;opacity:.6;animation:aiSnow linear infinite}
  @keyframes aiSnow{to{transform:translateY(240px) rotate(360deg)}}
  .ai-head{position:absolute;left:22px;top:18px;z-index:2;font:800 12px 'Outfit',sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--c)}
  .ai-skip{position:absolute;right:16px;top:14px;z-index:2;border:0;background:rgba(0,0,0,.35);color:#e8e4ff;font:700 12.5px 'Plus Jakarta Sans',sans-serif;padding:7px 12px;border-radius:99px;cursor:pointer}
  .ai-skip:hover{background:rgba(0,0,0,.55)}
  .ai-body{padding:6px 28px 24px;display:grid;gap:10px;min-height:150px}
  .ai-body h2{font:900 28px/1.1 'Outfit',sans-serif;animation:aiTxt .45s ease-out}
  .ai-body p{font-size:15.5px;line-height:1.55;color:#d6d0f5;animation:aiTxt .45s .05s ease-out both}
  .ai-body b{color:#fff}
  @keyframes aiTxt{from{opacity:0;transform:translateX(16px)}}
  .ai-foot{display:flex;align-items:center;gap:12px;padding:0 24px 22px}
  .ai-dots{display:flex;gap:6px;flex:1}
  .ai-dots i{width:8px;height:8px;border-radius:99px;background:rgba(255,255,255,.2);transition:.3s;cursor:pointer}
  .ai-dots i.on{width:26px;background:var(--c)}
  .ai-btn{height:44px;padding:0 18px;border:0;border-radius:14px;font:800 14px 'Plus Jakarta Sans',sans-serif;cursor:pointer;transition:transform .15s}
  .ai-btn:hover{transform:translateY(-2px)}
  .ai-prev{background:rgba(255,255,255,.08);color:#fff}
  .ai-next{background:linear-gradient(135deg,var(--c),color-mix(in srgb,var(--c) 60%,#e8344e));color:#140a24;box-shadow:0 10px 26px -8px var(--c)}
  .ai-never{display:flex;align-items:center;gap:6px;padding:0 24px 18px;margin-top:-8px;color:#a49ecb;font-size:12.5px;cursor:pointer}
  @media (prefers-reduced-motion:reduce){.ai-emo,.ai-flake{animation:none}}
  `;

  function show(force) {
    const T = TOURS[PAGE]; if (!T || document.querySelector('.ai')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const el = document.createElement('div'); el.className = 'ai'; el.style.setProperty('--c', T.color);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T.title);
    let i = 0;
    const flakes = Array.from({ length: 14 }, () => `<span class="ai-flake" style="left:${Math.random() * 100}%;font-size:${8 + Math.random() * 12}px;animation-duration:${4 + Math.random() * 5}s;animation-delay:${-Math.random() * 6}s">❄</span>`).join('');
    const render = () => {
      const [emo, h, p] = T.steps[i], last = i === T.steps.length - 1;
      el.innerHTML = `<div class="ai-box"><div class="ai-art">${flakes}<span class="ai-head">${T.title} · ${i + 1}/${T.steps.length}</span><button type="button" class="ai-skip" data-skip>Átugrom ✕</button><span class="ai-emo">${emo}</span></div>
        <div class="ai-body"><h2>${h}</h2><p>${p}</p></div>
        <div class="ai-foot"><div class="ai-dots">${T.steps.map((_, k) => `<i class="${k === i ? 'on' : ''}" data-go="${k}"></i>`).join('')}</div>
        ${i ? '<button type="button" class="ai-btn ai-prev" data-prev>← Vissza</button>' : ''}<button type="button" class="ai-btn ai-next" data-next>${last ? 'Kezdjük! 🎉' : 'Tovább →'}</button></div>
        ${force ? '' : '<label class="ai-never"><input type="checkbox" checked data-never> Ne mutasd újra</label>'}</div>`;
      el.querySelector('[data-next]').focus({ preventScroll: true });
    };
    const close = () => {
      const never = el.querySelector('[data-never]'); if (!never || never.checked) localStorage.setItem(KEY, String(Date.now()));
      el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => { el.remove(); st.remove(); }, 260);
      removeEventListener('keydown', key, true);
    };
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (i < T.steps.length - 1) { i++; render(); } else close(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (i) { i--; render(); } }
      else e.stopPropagation();
    };
    el.addEventListener('click', e => {
      if (e.target.closest('[data-skip]') || e.target === el) close();
      else if (e.target.closest('[data-next]')) { if (i < T.steps.length - 1) { i++; render(); } else close(); }
      else if (e.target.closest('[data-prev]')) { i--; render(); }
      else if (e.target.closest('[data-go]')) { i = +e.target.closest('[data-go]').dataset.go; render(); }
    });
    addEventListener('keydown', key, true);
    render(); document.body.append(el);
  }
  window.apexIntro = () => show(true);
  const go = () => { if (!localStorage.getItem(KEY)) setTimeout(() => show(false), PAGE === 'hall' ? 300 : 900); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go); else go();
})();
