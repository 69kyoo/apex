// =====================================================================
//  JÁTÉKOS-STATISZTIKÁK (025: player_stats, player_list, profile_extra)
//   · profileStats(): statisztika-kártyák a profilkártyára
//     (utolsó aktivitás, legnagyobb nyerés, aktuális egyenleg)
//   · openCompare(): összehasonlítás BÁRMELY játékossal – kereshető
//     játékosválasztó, profil-előnézet, animált számok, grafikonok
//  Minden szám az adatbázisból jön, semmi nincs beégetve.
// =====================================================================
import { countUp, activityText, esc, fmtN, elastic, swipe, burst } from './ui/fx.js';
import { miiSvg, miiOf } from './mii.js';

export const GAME_LABEL = { plinko: 'Vagyon-Plinko', wheel: 'Káosz Kerék', crash: 'Kassza Crash', avia: 'Jacht Pilóta', roulette: 'Közös Rulett', blackjack: 'Blackjack', mines: 'Aknamező', stocks: 'Seszták Tőzsde', chicken: 'Csirke a sztrádán', slot: 'Arany Hetes', heist: 'Kasszafúró' };
const GAME_COLOR = { plinko: '#ff4fa3', wheel: '#ffc93c', crash: '#3ef0c8', avia: '#4fc3ff', roulette: '#ff5b6e', blackjack: '#c77dff', mines: '#2dd4bf', stocks: '#b6f24a', chicken: '#ff8a3d', slot: '#fbbf24', heist: '#60a5fa' };
const fmtX = m => (Math.round(Number(m) * 100) / 100).toLocaleString('hu-HU', { maximumFractionDigits: 2 }) + '×';
const notReady = err => /player_stats|player_list|profile_extra|does not exist|could not find/i.test(err?.message || '');

// ---------------------------------------------------------------- kis avatar (figura > fotó > monogram)
export function faceHtml(p, size = 44, cls = 'st-face') {
  const m = miiOf(p);
  if (m) return `<span class="${cls} mii-av" style="--s:${size}px">${miiSvg(m, { size })}</span>`;
  if (p?.avatar_url) return `<span class="${cls}" style="--s:${size}px"><img src="${esc(p.avatar_url)}" alt="" loading="lazy"></span>`;
  const n = p?.display_name || p?.username || '?';
  return `<span class="${cls}" style="--s:${size}px;background:${esc(p?.color || '#7c5cff')}">${esc(Array.from(n)[0].toUpperCase())}</span>`;
}

// ---------------------------------------------------------------- profil statisztika-kártyák
/**
 * A profilkártyába illeszthető blokk. A tartalmat aszinkron tölti, és amíg a
 * kártya nyitva van, 20 másodpercenként frissíti (az egyenleg így mindig a tárolt érték).
 */
export function profileStats(api, userId, { onCompare } = {}) {
  const el = document.createElement('div');
  el.className = 'pst'; el.innerHTML = `<div class="pst-grid">${['🟢', '🏆', '🪙'].map(i => `<div class="pst-card sk"><i>${i}</i><b>&nbsp;</b><small>&nbsp;</small></div>`).join('')}</div>`;
  if (!api.rpc) { el.remove(); return el; }
  let timer = 0;
  async function load(first) {
    if (!el.isConnected && !first) { clearInterval(timer); return; }
    try {
      const x = await api.rpc('profile_extra', { p_user: userId });
      const act = x.activity || {}, bw = x.biggest_win;
      const on = act.state === 'online' || act.state === 'recent';
      if (first) {
        el.innerHTML = `<div class="pst-grid">
          <div class="pst-card act ${on ? 'on' : ''}"><i>${on ? '<span class="pst-live"></span>' : '🕒'}</i><b>${esc(activityText(act))}</b><small>Utolsó aktivitás</small></div>
          ${x.hidden ? '' : `<div class="pst-card win"><i>🏆</i><b data-n="win">${bw ? '+0' : '–'}</b><small>${bw ? `Legnagyobb nyerés · ${esc(GAME_LABEL[bw.game] || bw.game)}${bw.mult >= 2 ? ` · ${fmtX(bw.mult)}` : ''}` : 'Még nincs nyerése'}</small></div>
          <div class="pst-card bal"><i>🪙</i><b data-n="bal">0</b><small>Egyenleg · ${fmtN(x.rounds)} kör</small></div>`}
        </div>${onCompare ? '<button type="button" class="pst-cmp">⚔️ Összehasonlítás</button>' : ''}`;
        el.querySelector('.pst-cmp')?.addEventListener('click', e => { e.stopPropagation(); onCompare(userId); });
      } else {
        const a = el.querySelector('.pst-card.act'); if (a) { a.classList.toggle('on', on); a.querySelector('b').textContent = activityText(act); }
      }
      const w = el.querySelector('[data-n=win]'); if (w && bw) countUp(w, bw.amount, { fmt: n => '+' + fmtN(n) });
      const b = el.querySelector('[data-n=bal]'); if (b) countUp(b, x.balance);
    } catch (err) {
      if (first) el.innerHTML = notReady(err) ? '' : '<p class="pst-err">A statisztika most nem érhető el.</p>';
      clearInterval(timer);
    }
  }
  load(true);
  timer = setInterval(() => load(false), 20000);
  return el;
}

// ---------------------------------------------------------------- összehasonlítás
const METRICS = [
  { k: 'balance', l: 'Egyenleg', i: '🪙' },
  { k: 'total_won', l: 'Összes nyeremény', i: '💰' },
  { k: 'total_lost', l: 'Összes veszteség', i: '💸', low: true },
  { k: 'net', l: 'Nettó eredmény', i: '📈', signed: true },
  { k: 'biggest', l: 'Legnagyobb nyerés', i: '🏆', get: s => s.biggest_win?.amount || 0 },
  { k: 'best_mult', l: 'Legnagyobb szorzó', i: '✖️', fmt: v => v ? fmtX(v) : '–' },
  { k: 'rounds', l: 'Lejátszott kör', i: '🎲' },
  { k: 'wins', l: 'Nyert kör', i: '✅' },
  { k: 'losses', l: 'Vesztett kör', i: '❌', low: true },
  { k: 'win_rate', l: 'Nyerési arány', i: '🎯', fmt: v => (Math.round(v * 10) / 10).toLocaleString('hu-HU') + '%' },
  { k: 'wagered', l: 'Összes tét', i: '🎰' },
  { k: 'level', l: 'Szint', i: '⬢' },
];
const val = (m, s) => Number(m.get ? m.get(s) : s?.[m.k]) || 0;

/**
 * @param {{api:any, me:any, target?:string, toast?:Function, onProfile?:(id:string, el:Element)=>void, skin?:string}} o
 */
export async function openCompare({ api, me, target = null, toast, onProfile, skin = 'casino' }) {
  if (!api.rpc) return;
  document.querySelector('.cmp-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = `cmp-wrap cmp-${skin}`; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Játékosok összehasonlítása');
  wrap.innerHTML = `<div class="cmp-box">
    <header class="cmp-head"><div><b>⚔️ Összehasonlítás</b><small>Válassz bárkit, és nézd meg, ki áll jobban. Minden adat élő, az adatbázisból.</small></div><button type="button" class="cmp-x" aria-label="Bezárás">×</button></header>
    <div class="cmp-top">
      <div class="cmp-pl a" id="cmpA"></div>
      <div class="cmp-vs" aria-hidden="true">VS</div>
      <div class="cmp-pl b" id="cmpB">
        <div class="cmp-pick">
          <button type="button" class="cmp-sel" id="cmpSel" aria-haspopup="listbox" aria-expanded="false"><span class="cmp-sel-t">Válassz játékost…</span><i>▾</i></button>
          <div class="cmp-dd" id="cmpDd" hidden>
            <input type="search" id="cmpQ" placeholder="Keresés felhasználónévre…" autocomplete="off" aria-label="Játékos keresése">
            <ul role="listbox" id="cmpList"><li class="cmp-empty">Betöltés…</li></ul>
          </div>
        </div>
        <div class="cmp-card" id="cmpBCard"></div>
      </div>
    </div>
    <div class="cmp-body" id="cmpBody"><p class="cmp-empty big">Betöltés…</p></div>
  </div>`;
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const $ = s => wrap.querySelector(s);
  const close = () => { wrap.classList.remove('in'); wrap.classList.add('out'); setTimeout(() => wrap.remove(), 280); removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') { if (!$('#cmpDd').hidden) toggleDd(false); else close(); } };
  addEventListener('keydown', onKey);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  $('.cmp-x').onclick = close;
  elastic($('#cmpBody'));

  const cache = new Map();
  const stats = async id => { if (!cache.has(id)) cache.set(id, api.rpc('player_stats', { p_user: id })); try { return await cache.get(id); } catch (e) { cache.delete(id); throw e; } };
  let players = [], cur = null, mine = null, active = -1;

  function playerCard(s, who) {
    const act = activityText(s.activity), on = s.activity?.state === 'online' || s.activity?.state === 'recent';
    return `<div class="cmp-face" data-pid="${esc(s.id)}">${faceHtml(s, 72, 'cmp-av')}${on ? '<i class="cmp-on" title="Online"></i>' : ''}</div>
      <div class="cmp-who"><b>${esc(s.display_name || s.username)}${s.id === me.id ? ' <em>(te)</em>' : ''}</b><small>@${esc(s.username)} · ${s.level || 1}. szint</small>
      <span class="cmp-tags"><span>${esc(act)}</span>${s.favorite_game ? `<span>❤️ ${esc(GAME_LABEL[s.favorite_game] || s.favorite_game)}</span>` : ''}${s.streak_days ? `<span>🔥 ${s.streak_days} napos sorozat</span>` : ''}</span></div>`;
  }
  try { mine = await stats(me.id); $('#cmpA').innerHTML = `<div class="cmp-card">${playerCard(mine, 'a')}</div>`; }
  catch (err) { $('#cmpBody').innerHTML = `<p class="cmp-empty big">⚠️ ${notReady(err) ? 'A statisztika adatbázisa még nincs beállítva (supabase/migrations/025_notifications_reads_stats.sql).' : esc(err?.message || 'Hiba')}</p>`; return; }

  // ---------------------------------------------------------------- játékosválasztó
  async function loadPlayers(q = '') {
    try { players = (await api.rpc('player_list', { p_query: q, p_limit: 60 })).filter(p => p.id !== me.id); }
    catch { players = []; }
    renderList();
  }
  function renderList() {
    const l = $('#cmpList');
    l.innerHTML = players.length ? players.map((p, i) => `<li role="option" id="cmpo${i}" data-id="${esc(p.id)}" aria-selected="${p.id === cur}" class="${i === active ? 'act' : ''}">${faceHtml(p, 34)}<span><b>${esc(p.display_name || p.username)}</b><small>@${esc(p.username)} · ${p.level || 1}. szint · ${fmtN(p.rounds)} kör</small></span><em>${fmtN(p.balance)}</em></li>`).join('') : '<li class="cmp-empty">Nincs ilyen játékos.</li>';
  }
  function toggleDd(v) {
    $('#cmpDd').hidden = !v; $('#cmpSel').setAttribute('aria-expanded', String(v));
    if (v) { active = -1; $('#cmpQ').value = ''; loadPlayers(); setTimeout(() => $('#cmpQ').focus(), 30); }
  }
  $('#cmpSel').onclick = e => { e.stopPropagation(); toggleDd($('#cmpDd').hidden); };
  wrap.addEventListener('click', e => { if (!e.target.closest('.cmp-pick')) toggleDd(false); });
  let qt = 0;
  $('#cmpQ').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { active = -1; loadPlayers(e.target.value); }, 180); });
  $('#cmpQ').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, Math.min(players.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))); renderList(); $('#cmpList .act')?.scrollIntoView({ block: 'nearest' }); $('#cmpQ').setAttribute('aria-activedescendant', 'cmpo' + active); }
    if (e.key === 'Enter' && players[active]) { e.preventDefault(); pick(players[active].id); }
  });
  $('#cmpList').addEventListener('click', e => { const li = e.target.closest('[data-id]'); if (li) pick(li.dataset.id); });
  wrap.addEventListener('click', e => { const f = e.target.closest('.cmp-face[data-pid]'); if (f && onProfile) onProfile(f.dataset.pid, f); });

  async function pick(id) {
    toggleDd(false);
    if (!id || id === me.id) return;
    cur = id;
    $('#cmpBCard').classList.add('loading');
    try {
      const s = await stats(id);
      if (cur !== id) return;
      $('#cmpSel .cmp-sel-t').innerHTML = `${faceHtml(s, 24)} ${esc(s.display_name || s.username)}`;
      $('#cmpBCard').innerHTML = playerCard(s, 'b');
      $('#cmpBCard').classList.remove('loading');
      $('#cmpBCard').animate([{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      renderBody(mine, s);
    } catch (err) { $('#cmpBCard').classList.remove('loading'); toast?.(esc(err?.message || 'Nem sikerült betölteni.'), 'err'); }
  }

  // ---------------------------------------------------------------- összevetés
  function renderBody(a, b) {
    const lead = { a: 0, b: 0 };
    const rows = METRICS.map(m => {
      const va = val(m, a), vb = val(m, b), max = Math.max(Math.abs(va), Math.abs(vb), 1);
      const better = va === vb ? null : (m.low ? (va < vb ? 'a' : 'b') : (va > vb ? 'a' : 'b'));
      if (better) lead[better]++;
      const f = m.fmt || (v => (m.signed && v > 0 ? '+' : m.signed && v < 0 ? '−' : '') + fmtN(Math.abs(v)));
      const diff = Math.abs(va - vb);
      return `<div class="cmp-row" data-k="${m.k}">
        <div class="cmp-v a${better === 'a' ? ' lead' : ''}${m.signed && va < 0 ? ' neg' : ''}"><b data-to="${va}" data-f="${m.k}">${f(0)}</b><span class="cmp-bar"><i style="--w:${(Math.abs(va) / max * 100).toFixed(1)}%"></i></span></div>
        <div class="cmp-k"><i>${m.i}</i><span>${m.l}</span>${better && diff ? `<em class="${better}">${better === 'a' ? '◀' : ''} ${m.fmt ? m.fmt(diff) : fmtN(diff)} ${better === 'b' ? '▶' : ''}</em>` : '<em>döntetlen</em>'}</div>
        <div class="cmp-v b${better === 'b' ? ' lead' : ''}${m.signed && vb < 0 ? ' neg' : ''}"><b data-to="${vb}" data-f="${m.k}">${f(0)}</b><span class="cmp-bar"><i style="--w:${(Math.abs(vb) / max * 100).toFixed(1)}%"></i></span></div>
      </div>`;
    }).join('');
    const verdict = lead.a === lead.b ? '🤝 Fej fej mellett álltok.' : lead.a > lead.b ? `🏅 Te vezetsz: ${lead.a}–${lead.b} kategóriában.` : `🔥 ${esc(b.display_name || b.username)} vezet: ${lead.b}–${lead.a} kategóriában.`;
    $('#cmpBody').innerHTML = `
      <div class="cmp-verdict">${verdict}</div>
      <div class="cmp-charts">
        <figure class="cmp-radar"><figcaption>Profil-összevetés</figcaption>${radar(a, b)}<div class="cmp-leg"><span class="a">${esc(a.display_name || a.username)}</span><span class="b">${esc(b.display_name || b.username)}</span></div></figure>
        <figure class="cmp-games"><figcaption>Kedvenc játékok (lejátszott körök)</figcaption>${gamesChart(a, b)}</figure>
      </div>
      <div class="cmp-rows">${rows}</div>
      <div class="cmp-wins">${bigWin(a, 'a')}${bigWin(b, 'b')}</div>`;
    $('#cmpBody').querySelectorAll('b[data-to]').forEach((el, i) => {
      const m = METRICS.find(x => x.k === el.dataset.f), f = m.fmt || (v => (m.signed && v > 0 ? '+' : m.signed && v < 0 ? '−' : '') + fmtN(Math.abs(v)));
      setTimeout(() => countUp(el, Number(el.dataset.to), { from: 0, dur: 800, fmt: f }), i * 25);
    });
    requestAnimationFrame(() => $('#cmpBody').classList.add('cmp-go'));
    if (lead.a > lead.b) burst($('.cmp-vs'), undefined, { count: 16, shape: 'star' });
  }
  function bigWin(s, who) {
    const w = s.biggest_win;
    return `<div class="cmp-bw ${who}"><small>${esc(s.display_name || s.username)} legnagyobb nyerése</small>${w ? `<b>+${fmtN(w.amount)}</b><span>${esc(GAME_LABEL[w.game] || w.game)} · ${fmtX(w.mult)} · ${new Date(w.at).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}</span>` : '<b>–</b><span>Még nem nyert</span>'}</div>`;
  }
  // radar: logaritmikusan normált tengelyek (nagy egyenlegek mellett is olvasható)
  function radar(a, b) {
    const axes = [['Egyenleg', s => s.balance], ['Nyeremény', s => s.total_won], ['Körök', s => s.rounds], ['Nyerési %', s => s.win_rate, true], ['Szorzó', s => s.best_mult], ['Szint', s => s.level]];
    const N = axes.length, R = 78, cx = 110, cy = 100;
    const norm = (v, pct) => pct ? Math.max(0, Math.min(1, v / 100)) : v;
    const scale = axes.map(([, g, pct]) => { const m = Math.max(norm(g(a) || 0, pct), norm(g(b) || 0, pct), pct ? 1 : 1); return pct ? 1 : Math.log10(m + 1); });
    const pt = (i, k) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(ang) * R * k, cy + Math.sin(ang) * R * k]; };
    const poly = s => axes.map(([, g, pct], i) => { const v = norm(g(s) || 0, pct); const k = pct ? v : (scale[i] ? Math.log10(v + 1) / scale[i] : 0); return pt(i, Math.max(.04, k)).map(n => n.toFixed(1)).join(','); }).join(' ');
    return `<svg viewBox="0 0 220 210" class="cmp-rsvg">${[.25, .5, .75, 1].map(k => `<polygon points="${axes.map((_, i) => pt(i, k).join(',')).join(' ')}" class="grid"/>`).join('')}
      ${axes.map((x, i) => { const [ex, ey] = pt(i, 1), [lx, ly] = pt(i, 1.2); return `<line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" class="grid"/><text x="${lx}" y="${ly + 3}" text-anchor="middle">${x[0]}</text>`; }).join('')}
      <polygon points="${poly(a)}" class="pa"/><polygon points="${poly(b)}" class="pb"/></svg>`;
  }
  function gamesChart(a, b) {
    const ga = new Map((a.games || []).map(g => [g.game, g])), gb = new Map((b.games || []).map(g => [g.game, g]));
    const keys = [...new Set([...ga.keys(), ...gb.keys()])].sort((x, y) => ((gb.get(y)?.rounds || 0) + (ga.get(y)?.rounds || 0)) - ((gb.get(x)?.rounds || 0) + (ga.get(x)?.rounds || 0))).slice(0, 6);
    if (!keys.length) return '<p class="cmp-empty">Még egyikőtök sem játszott.</p>';
    const max = Math.max(1, ...keys.flatMap(k => [ga.get(k)?.rounds || 0, gb.get(k)?.rounds || 0]));
    return `<div class="cmp-gl">${keys.map(k => `<div class="cmp-g"><span style="--gc:${GAME_COLOR[k] || '#888'}">${esc(GAME_LABEL[k] || k)}</span>
      <i class="a" style="--w:${((ga.get(k)?.rounds || 0) / max * 100).toFixed(1)}%" title="${fmtN(ga.get(k)?.rounds || 0)} kör"></i>
      <i class="b" style="--w:${((gb.get(k)?.rounds || 0) / max * 100).toFixed(1)}%" title="${fmtN(gb.get(k)?.rounds || 0)} kör"></i></div>`).join('')}</div>`;
  }

  // telefonon húzással lapozhatsz a következő / előző játékosra
  swipe($('#cmpB'), { threshold: 90, onEnd: async dir => {
    if (!dir || !players.length) { if (!players.length) await loadPlayers(); if (!dir) return; }
    const i = players.findIndex(p => p.id === cur), n = players[(i - dir + players.length) % players.length];
    if (n) pick(n.id);
  } });

  await loadPlayers();
  const first = target && target !== me.id ? target : players[0]?.id;
  if (first) pick(first);
  else $('#cmpBody').innerHTML = '<p class="cmp-empty big">Még nincs kivel összehasonlítani. Hívj meg valakit a kaszinóba! 🎰</p>';
}
