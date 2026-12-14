// =====================================================================
//  KÖZÖSSÉGI TÉR (033_community.sql)
//  Egy modul az Apexnek és a kaszinónak: heti cél, hírfolyam, heti verseny,
//  csapatok, aukció és ritka tárgyak, Hírességek fala, statisztika,
//  szavazás, köszi pontok, vendégkönyv, születésnap, jackpot.
// =====================================================================
let C = null;   // { api, me, skin, toast(html, kind), setBalance?(n), showCard?(id, el), goTable?() }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(Number(n) || 0).toLocaleString('hu-HU');
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const errMsg = e => String(e?.message || e || 'Hiba történt.');
const rpc = (fn, args = {}) => C.api.rpc(fn, args);
const dn = u => u ? (u.display_name || u.username || 'valaki') : 'valaki';
const uname = u => u ? `<b class="cm-u" data-uid="${esc(u.id)}" style="color:${esc(u.color || '#ffc93c')}">${esc(dn(u))}</b>` : '<b>valaki</b>';
const av = (u, cls = 'cm-av') => u?.avatar_url ? `<img class="${cls}" src="${esc(u.avatar_url)}" alt="">` : `<i class="${cls}" style="background:${esc(u?.color || '#556')}">${esc((dn(u)[0] || '?').toUpperCase())}</i>`;
const toast = (h, k = '') => C?.toast?.(h, k);
const bal = r => { if (r && r.balance != null) C.setBalance?.(Number(r.balance)); };

export const GAME_NAMES = { plinko: 'Vagyon-Plinko', roulette: 'Rulett', wheel: 'Káosz Kerék', crash: 'Kassza Crash', avia: 'Jacht-repülő', blackjack: 'Blackjack',
  mines: 'Aknamező', stocks: 'Tőzsde', chicken: 'Csirke', slot: 'Nyerőgép', heist: 'Rablás', bjtable: 'Közös Blackjack' };
const gname = g => GAME_NAMES[g] || g;

export function left(to) {
  let s = Math.max(0, Math.floor((new Date(to).getTime() - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
  return d ? `${d} nap ${h} óra` : h ? `${h} óra ${m} perc` : m ? `${m} perc ${s} mp` : `${s} mp`;
}
const ago = at => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(at).getTime()) / 1000));
  return s < 60 ? 'most' : s < 3600 ? `${Math.floor(s / 60)} perce` : s < 86400 ? `${Math.floor(s / 3600)} órája` : `${Math.floor(s / 86400)} napja`;
};

// achievementek nevei (a kaszinó küldetés-moduljából, ha betölthető)
let ACH = null;
const achDefs = () => (ACH ??= import('../casino/quests.js').then(m => Object.fromEntries(m.ACH.map(a => [a.id, a]))).catch(() => ({})));
let RARE = null;
const rareDefs = async () => (RARE ??= rpc('cm_rare_shop').then(l => Object.fromEntries(l.map(r => [r.id, r]))).catch(() => { RARE = null; return {}; }));

// ---------------------------------------------------------------- indítás
export function initCommunity(ctx) {
  C = ctx;
  watchPolls();
  if (!C.me) return;
  setTimeout(() => birthdayCheck().catch(() => {}), 1800);
  setTimeout(() => jackpotCheck().catch(() => {}), 2600);
  if (C.skin === 'casino') setInterval(() => jackpotCheck().catch(() => {}), 60000);
  import('./tour.js?v=1').then(m => m.maybeTour({ open: openHub, skin: C.skin, goTable: C.goTable })).catch(() => {});
}

// ---------------------------------------------------------------- modal
let ov = null;
function modal(html, cls = '') {
  closeModal();
  ov = Object.assign(document.createElement('div'), { className: 'cm-ov ' + (C?.skin || '') });
  ov.innerHTML = `<div class="cm-box ${cls}" role="dialog" aria-modal="true"><button class="cm-x" type="button" aria-label="Bezárás">✕</button>${html}</div>`;
  document.body.append(ov);
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('.cm-x')) closeModal(); });
  requestAnimationFrame(() => ov?.classList.add('in'));
  return ov.querySelector('.cm-box');
}
export function closeModal() { stopTimers(); ov?.remove(); ov = null; }
addEventListener('keydown', e => { if (e.key === 'Escape' && ov) closeModal(); });
let timers = [];
const every = (fn, ms) => { timers.push(setInterval(fn, ms)); };
function stopTimers() { timers.forEach(clearInterval); timers = []; }

const TABS = [
  ['home', '🏠', 'Áttekintés'], ['tourney', '🏆', 'Heti verseny'], ['teams', '👥', 'Csapatok'], ['market', '🔨', 'Aukció & ritkaságok'],
  ['fame', '⭐', 'Hírességek fala'], ['stats', '📈', 'Statisztikám'], ['table', '🃏', 'Közös asztal'],
];

export function openHub(tab = 'home') {
  const box = modal(`<header class="cm-hd"><h2>🎉 Közösségi tér</h2><p>Közös célok, verseny, csapatok és minden, ami közösen jobb.</p></header>
    <nav class="cm-tabs" role="tablist">${TABS.map(([k, i, n]) => `<button type="button" role="tab" data-tab="${k}"><span>${i}</span>${n}</button>`).join('')}</nav>
    <div class="cm-body"></div>`, 'cm-hub');
  box.querySelector('.cm-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  box.addEventListener('click', e => {
    const u = e.target.closest('.cm-u[data-uid]');
    if (u && C.showCard) { e.preventDefault(); e.stopPropagation(); C.showCard(u.dataset.uid, u); }
  });
  const body = box.querySelector('.cm-body');
  async function show(k) {
    stopTimers();
    box.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === k));
    body.innerHTML = '<p class="cm-load">Betöltés…</p>';
    body.scrollTop = 0;
    try { await PAGES[k](body); }
    catch (e) { body.innerHTML = `<p class="cm-err">${esc(errMsg(e))}</p>${/function|séma|schema|exist/i.test(errMsg(e)) ? '<p class="cm-note">Ha ezt látod, a 033-as adatbázis-frissítés még nincs lefuttatva.</p>' : ''}`; }
  }
  show(TABS.some(t => t[0] === tab) ? tab : 'home');
}

// ---------------------------------------------------------------- oldalak
const PAGES = {
  async home(el) {
    const [g, jp, bd, feed] = await Promise.all([rpc('cm_goal'), rpc('cm_jackpot'), rpc('cm_bday'), rpc('cm_feed_list', { p_limit: 40 })]);
    const pct = Math.min(100, g.done / g.target * 100);
    el.innerHTML = `<div class="cm-grid2">
      <section class="cm-card cm-goal">
        <h3>🎯 Közös heti cél</h3>
        <p class="cm-sub">Pörgessetek le együtt <b>${fmt(g.target)}</b> kört a héten (legalább 10 coin tét). Ha megvan, mindenki, aki játszott, felveheti a jutalmat: <b>${fmt(g.reward)} coin</b> és <b>24 óra dupla XP</b>.</p>
        <div class="cm-bar big"><i style="width:${pct.toFixed(1)}%"></i><span>${fmt(g.done)} / ${fmt(g.target)} kör</span></div>
        <div class="cm-meta"><span>👥 ${fmt(g.people)} játékos</span><span>🙋 A te köreid: <b>${fmt(g.mine)}</b></span><span>⏳ <b data-cd="${esc(g.ends_at)}">${left(g.ends_at)}</b> van hátra</span></div>
        ${g.top.length ? `<ol class="cm-mini">${g.top.map(u => `<li>${av(u)}${uname(u)}<span>${fmt(u.n)} kör</span></li>`).join('')}</ol>` : ''}
        ${g.claimed ? `<p class="cm-ok">✅ Felvetted a jutalmat.${g.boost_until ? ` Dupla XP még <b data-cd="${esc(g.boost_until)}">${left(g.boost_until)}</b>.` : ''}</p>`
          : g.reached ? (g.mine ? '<button class="cm-btn gold" data-goal>🎁 Jutalom felvétele</button>' : '<p class="cm-note">A cél megvan! A jutalomhoz játssz legalább egy kört a héten.</p>') : ''}
      </section>
      <section class="cm-card cm-jp">
        <h3>💰 Progresszív jackpot</h3>
        <b class="cm-jp-n" data-jp="${jp.amount}">${fmt(jp.amount)}</b><small>coin a közös kasszában</small>
        <p class="cm-sub">Minden legalább 10 coin tétű kör 1%-át Seszták bácsi beteszi a kasszába, és bármelyik körrel megütheted az egészet. Minél nagyobb a tét, annál nagyobb az esély.</p>
        ${jp.last_user ? `<p class="cm-meta">Legutóbb ${uname(jp.last_user)} vitte el: <b>${fmt(jp.last_amount)}</b> coin (${esc(gname(jp.last_game))}, ${ago(jp.last_at)}).</p>` : '<p class="cm-meta">Még senki nem ütötte meg. Lehetsz te az első!</p>'}
      </section>
    </div>
    <div class="cm-grid2">
      <section class="cm-card cm-bday">
        <h3>🎂 Születésnapok</h3>
        ${bd.celebrants.length ? `<p class="cm-party">🎉 Ma ${bd.celebrants.map(uname).join(', ')} ünnepel! Küldj egy köszit! 🙏</p>` : '<p class="cm-sub">Ma senkinek nincs születésnapja.</p>'}
        ${bd.upcoming.length ? `<ul class="cm-list">${bd.upcoming.slice(0, 5).map(u => `<li>${av(u)}${uname(u)}<span>${esc(u.date.replace('-', '. '))}.</span></li>`).join('')}</ul>` : ''}
        <form class="cm-bdform"><label>A te születésnapod <small>(csak hónap és nap, az évet senki nem látja)</small></label>
          <div class="cm-row"><select name="m"><option value="">hónap</option>${['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'].map((n, i) => `<option value="${i + 1}" ${bd.birthday && +bd.birthday.slice(0, 2) === i + 1 ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <select name="d"><option value="">nap</option>${Array.from({ length: 31 }, (_, i) => `<option ${bd.birthday && +bd.birthday.slice(3) === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
          <button class="cm-btn" type="submit">Mentés</button></div>
          <small class="cm-note">A születésnapodon ${fmt(bd.gift)} coin ajándék jár, és mindenki látja, hogy ünnepelsz.</small>
          ${bd.claimable ? '<button class="cm-btn gold" type="button" data-bday>🎁 Születésnapi ajándék felvétele</button>' : ''}
        </form>
      </section>
      <section class="cm-card cm-feedc"><h3>📰 Mi történt mostanában?</h3>${await feedHtml(feed)}</section>
    </div>`;
    el.querySelector('[data-goal]')?.addEventListener('click', async e => {
      e.target.disabled = true;
      try { const r = await rpc('cm_goal_claim'); bal(r); confetti(); toast(`🎯 +${fmt(r.reward)} coin, és 24 óráig dupla XP!`, 'ok'); PAGES.home(el); }
      catch (err) { toast(esc(errMsg(err)), 'err'); e.target.disabled = false; }
    });
    el.querySelector('.cm-bdform').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      try { const r = await rpc('cm_bday_set', { p_month: f.m.value ? +f.m.value : null, p_day: f.d.value ? +f.d.value : null }); toast(r.birthday ? '🎂 Elmentve.' : 'Születésnap törölve.', 'ok'); PAGES.home(el); if (r.today) birthdayCheck(); }
      catch (err) { toast(esc(errMsg(err)), 'err'); }
    });
    el.querySelector('[data-bday]')?.addEventListener('click', () => birthdayCheck());
    tickCountdowns(el);
  },

  async tourney(el) {
    const tr = await rpc('cm_tourney');
    const mine = tr.last.find(u => u.id === C.me.id);
    el.innerHTML = `<section class="cm-card cm-tour">
      <h3>🏆 Heti verseny</h3>
      <p class="cm-sub">Az nyer, akinek a héten a legnagyobb a <b>nettó nyeresége</b> a kaszinó játékaiban (legalább ${tr.min_rounds} kör kell). Hétfőn éjfélkor zárul, a díjat a dobogósok jövő héten vehetik fel.</p>
      <div class="cm-prizes">${tr.prizes.map((p, i) => `<div class="p${i + 1}"><span>${['🥇', '🥈', '🥉'][i]}</span><b>${fmt(p)}</b><small>coin</small></div>`).join('')}</div>
      <p class="cm-meta">⏳ Zárás: <b data-cd="${esc(tr.ends_at)}">${left(tr.ends_at)}</b> múlva · Te: ${tr.me ? `<b>${tr.me.place}.</b> hely, ${sgn(tr.me.net)} coin` : `még ${Math.max(0, tr.min_rounds - tr.my_rounds)} kör kell a nevezéshez`}${tr.wins ? ` · Eddigi győzelmeid: <b>🏆×${tr.wins}</b>` : ''}</p>
      ${tr.top.length ? `<table class="cm-tbl"><thead><tr><th>#</th><th>Játékos</th><th>Kör</th><th>Nettó</th></tr></thead><tbody>
        ${tr.top.map(u => `<tr class="${u.id === C.me.id ? 'me' : ''}"><td>${['🥇', '🥈', '🥉'][u.place - 1] || u.place}</td><td>${av(u)}${uname(u)}</td><td>${fmt(u.rounds)}</td><td class="${u.net >= 0 ? 'pos' : 'neg'}">${sgn(u.net)}</td></tr>`).join('')}
      </tbody></table>` : '<p class="cm-empty">Még senki nem nevezett a héten. Játssz 10 kört, és máris a listán vagy!</p>'}
    </section>
    <section class="cm-card"><h3>Múlt heti dobogó</h3>
      ${tr.last.length ? `<ol class="cm-podium">${tr.last.map(u => `<li class="p${u.place}">${['🥇', '🥈', '🥉'][u.place - 1]} ${av(u)}${uname(u)}<span>${sgn(u.net)} coin</span>${u.claimed ? '<em>díj felvéve</em>' : ''}</li>`).join('')}</ol>` : '<p class="cm-empty">Múlt héten még nem volt verseny.</p>'}
      ${mine && !mine.claimed ? `<button class="cm-btn gold" data-tclaim>🏆 ${mine.place}. helyezés díja: ${fmt(tr.prizes[mine.place - 1])} coin</button>` : ''}
    </section>`;
    el.querySelector('[data-tclaim]')?.addEventListener('click', async e => {
      e.target.disabled = true;
      try { const r = await rpc('cm_tourney_claim'); bal(r); confetti(); toast(`🏆 +${fmt(r.reward)} coin!`, 'ok'); PAGES.tourney(el); }
      catch (err) { toast(esc(errMsg(err)), 'err'); e.target.disabled = false; }
    });
    tickCountdowns(el);
  },

  async teams(el) {
    const tl = await rpc('cm_team_list');
    const my = tl.teams.find(t => t.id === tl.mine);
    const medal = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
    const board = `<section class="cm-card"><h3>👥 Csapat-ranglista <small>e heti körök (min. 10 coin tét) · zárás <b data-cd="${esc(tl.ends_at)}">${left(tl.ends_at)}</b> múlva</small></h3>
      ${tl.teams.length ? `<ol class="cm-teams">${tl.teams.map((t, i) => `<li style="--tc:${esc(t.color)}" class="${t.id === tl.mine ? 'mine' : ''}">
        <span class="cm-tm-rank">${medal(i)}</span><span class="cm-tm-flag">${esc(t.emoji)}</span>
        <div class="cm-tm-info"><b>${esc(t.name)}</b><small>${t.members.map(m => uname(m) + (m.id === t.owner ? ' 👑' : '')).join(', ')}</small></div>
        <div class="cm-tm-score"><b>${fmt(t.score)}</b><small>kör · ${sgn(t.net)}</small></div>
        ${!tl.mine && t.members.length < tl.max ? `<button class="cm-btn sm" data-join="${t.id}">Csatlakozom</button>` : `<small class="cm-tm-n">${t.members.length}/${tl.max}</small>`}
      </li>`).join('')}</ol>` : '<p class="cm-empty">Még nincs egy csapat sem. Alapítsd meg az elsőt!</p>'}</section>`;
    if (my) {
      el.innerHTML = `<div class="cm-grid2 wide-l"><section class="cm-card cm-tchat" style="--tc:${esc(my.color)}">
          <h3>${esc(my.emoji)} ${esc(my.name)} <small>csapatchat</small></h3>
          <div class="cm-tmsgs"><p class="cm-load">Betöltés…</p></div>
          <form class="cm-tform"><input maxlength="500" placeholder="Írj a csapatnak…" autocomplete="off"><button class="cm-btn">Küldés</button></form>
          <button class="cm-link" data-leave>🚪 Kilépés a csapatból</button>
        </section>${board}</div>`;
      const box = el.querySelector('.cm-tmsgs'); let lastId = 0, first = true;
      const pull = async () => {
        const l = await rpc('cm_team_msgs', { p_after: lastId }).catch(() => []);
        if (first) { box.innerHTML = l.length ? '' : '<p class="cm-empty">Még nincs üzenet. Köszönj be a csapatnak! 👋</p>'; first = false; }
        if (!l.length) return;
        box.querySelector('.cm-empty')?.remove();
        const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        box.insertAdjacentHTML('beforeend', l.map(m => m.user
          ? `<div class="cm-tm ${m.user.id === C.me.id ? 'mine' : ''}">${av(m.user)}<div><b style="color:${esc(m.user.color)}">${esc(dn(m.user))}</b><p>${esc(m.content)}</p><time>${new Date(m.created_at).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}</time></div></div>`
          : `<p class="cm-tsys">${esc(m.content)}</p>`).join(''));
        lastId = l[l.length - 1].id;
        if (atEnd || l.length > 5) box.scrollTop = box.scrollHeight;
      };
      await pull(); every(pull, 4000);
      el.querySelector('.cm-tform').addEventListener('submit', async e => {
        e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return; i.value = '';
        try { await rpc('cm_team_send', { p_text: v }); await pull(); box.scrollTop = box.scrollHeight; } catch (err) { toast(esc(errMsg(err)), 'err'); i.value = v; }
      });
      el.querySelector('[data-leave]').addEventListener('click', async () => {
        if (!confirm(`Biztosan kilépsz a(z) ${my.name} csapatból?`)) return;
        try { await rpc('cm_team_leave'); toast('Kiléptél a csapatból.'); PAGES.teams(el); } catch (err) { toast(esc(errMsg(err)), 'err'); }
      });
    } else {
      const EM = ['🔥', '⚡', '🦊', '🐺', '🦅', '🐉', '🚀', '⚙️', '🔧', '🛠️', '🎯', '💎', '🍀', '☕', '🍕', '👾'];
      el.innerHTML = `<div class="cm-grid2 wide-r">${board}
        <section class="cm-card"><h3>Új csapat alapítása</h3>
          <p class="cm-sub">Max. ${tl.max} fő. A csapat pontja a tagok e heti köreinek száma. Az alapítás <b>${fmt(tl.cost)} coin</b>.</p>
          <form class="cm-newteam">
            <label>Név<input name="n" maxlength="24" minlength="3" required placeholder="pl. Forrasztó Brigád"></label>
            <label>Jelkép</label><div class="cm-emos">${EM.map((e, i) => `<label><input type="radio" name="e" value="${e}" ${i ? '' : 'checked'}><span>${e}</span></label>`).join('')}</div>
            <label>Szín<input type="color" name="c" value="#2f855a"></label>
            <button class="cm-btn gold">Csapat alapítása (${fmt(tl.cost)} coin)</button>
          </form></section></div>`;
      el.querySelector('.cm-newteam').addEventListener('submit', async e => {
        e.preventDefault(); const f = e.target;
        try { const r = await rpc('cm_team_create', { p_name: f.n.value, p_emoji: f.e.value, p_color: f.c.value }); bal(r); confetti(60); toast('👥 Megvan a csapatod!', 'ok'); PAGES.teams(el); }
        catch (err) { toast(esc(errMsg(err)), 'err'); }
      });
    }
    el.querySelectorAll('[data-join]').forEach(b => b.addEventListener('click', async () => {
      try { await rpc('cm_team_join', { p_team: +b.dataset.join }); toast('👋 Beléptél a csapatba!', 'ok'); PAGES.teams(el); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    }));
    tickCountdowns(el);
  },

  async market(el) {
    const [au, shop] = await Promise.all([rpc('cm_auction'), rpc('cm_rare_shop')]);
    RARE = Promise.resolve(Object.fromEntries(shop.map(r => [r.id, r])));
    el.innerHTML = `<section class="cm-card cm-auction">
        <div class="cm-au-item"><span class="cm-au-ic">${esc(au.item?.i || '❔')}</span><div><small>A HÉT AUKCIÓJA · csak itt szerezhető meg</small><h3>${esc(au.item?.n || '')}</h3>
          <p class="cm-sub">A legmagasabb licit viszi vasárnap este 8-kor. Ha túllicitálnak, a coinodat azonnal visszakapod. Az utolsó 5 percben érkező licit 5 perccel meghosszabbítja az aukciót.</p></div></div>
        <div class="cm-au-state">
          <div><small>Legmagasabb licit</small><b>${au.top_bid ? fmt(au.top_bid) : '–'}</b><span>${au.top_user ? (au.mine ? '🙋 a tiéd!' : uname(au.top_user)) : 'még senki'} · ${au.bids} licit</span></div>
          <div><small>${au.open ? 'Zárásig' : 'Lezárult'}</small><b data-cd="${esc(au.ends_at)}">${au.open ? left(au.ends_at) : '–'}</b></div>
        </div>
        ${au.open ? `<form class="cm-bid"><input type="number" name="a" min="${au.min_next}" step="1000" value="${au.min_next}"><button class="cm-btn gold">🔨 Licitálok</button><small>Minimum: ${fmt(au.min_next)} coin</small></form>` : ''}
        ${au.history.length ? `<h4>Korábbi aukciók</h4><ul class="cm-list">${au.history.map(h => `<li><span class="cm-ic">${esc(h.item?.i)}</span>${esc(h.item?.n)} – ${uname(h.user)}<span>${fmt(h.price)} coin</span></li>`).join('')}</ul>` : ''}
      </section>
      <section class="cm-card"><h3>💎 Ritka tárgyak <small>Örökre a tieid, és ott virítanak a profilkártyádon.</small></h3>
        <div class="cm-rares">${shop.map(r => `<div class="cm-rare ${r.owned ? 'own' : ''} ${r.p == null ? 'auc' : ''}">
          <span class="cm-rare-ic">${esc(r.i)}</span><b>${esc(r.n)}</b><small>${esc(r.d)}</small>
          <em>${r.owners ? `${r.owners} embernek van meg` : 'még senkinek sincs meg'}</em>
          ${r.owned ? '<span class="cm-tag ok">✓ A tiéd</span>' : r.p == null ? '<span class="cm-tag">csak aukción</span>' : `<button class="cm-btn sm" data-buy="${esc(r.id)}">${fmt(r.p)} coin</button>`}
        </div>`).join('')}</div>
      </section>`;
    el.querySelector('.cm-bid')?.addEventListener('submit', async e => {
      e.preventDefault(); const v = Math.floor(+e.target.a.value);
      if (!confirm(`Biztosan licitálsz ${fmt(v)} coint? (Ha túllicitálnak, visszakapod.)`)) return;
      try { const r = await rpc('cm_auction_bid', { p_amount: v }); bal(r); toast('🔨 Te vezetsz!', 'ok'); PAGES.market(el); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    });
    el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => {
      const r0 = shop.find(r => r.id === b.dataset.buy);
      if (!confirm(`Megveszed: ${r0.n} – ${fmt(r0.p)} coin?`)) return;
      try { const r = await rpc('cm_rare_buy', { p_item: r0.id }); bal(r); confetti(80); toast(`${esc(r0.i)} A tiéd: ${esc(r0.n)}!`, 'ok'); PAGES.market(el); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    }));
    tickCountdowns(el, () => PAGES.market(el));
  },

  async fame(el) {
    const f = await rpc('cm_fame');
    const max = Math.max(...f.items.map(i => i.amount), f.min);
    el.innerHTML = `<section class="cm-card"><h3>⭐ Hírességek fala</h3>
      <p class="cm-sub">Fizess coint, és az üzeneted egy hétig itt ragyog mindenki előtt. Aki többet fizet, nagyobb betűvel és előrébb kerül.</p>
      <form class="cm-fform"><input name="t" maxlength="120" minlength="2" required placeholder="Az üzeneted az utókornak…"><input name="a" type="number" min="${f.min}" step="5000" value="${f.min}"><button class="cm-btn gold">⭐ Felkerülök</button></form>
      <div class="cm-wall">${f.items.length ? f.items.map((i, n) => `<figure class="cm-fame" style="--s:${(0.9 + 0.8 * Math.sqrt(i.amount / max)).toFixed(2)}">
        <blockquote>„${esc(i.content)}”</blockquote><figcaption>${av(i.user)}${uname(i.user)}<span>${fmt(i.amount)} coin · még ${left(i.expires_at)}</span></figcaption>${n === 0 ? '<i class="cm-crown">👑</i>' : ''}</figure>`).join('')
        : '<p class="cm-empty">A fal még üres. Legyél te az első híresség!</p>'}</div></section>`;
    el.querySelector('.cm-fform').addEventListener('submit', async e => {
      e.preventDefault(); const t = e.target;
      if (!confirm(`${fmt(+t.a.value)} coinért felkerülsz a falra egy hétre. Mehet?`)) return;
      try { const r = await rpc('cm_fame_post', { p_text: t.t.value, p_amount: Math.floor(+t.a.value) }); bal(r); confetti(60); toast('⭐ Híres lettél!', 'ok'); PAGES.fame(el); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    });
  },

  async stats(el) {
    const s = await rpc('cm_stats');
    if (!s.rounds) { el.innerHTML = '<section class="cm-card"><h3>📈 Statisztikám</h3><p class="cm-empty">Még nem játszottál a kaszinóban. Pörgess egyet, és itt látod majd a számaidat!</p></section>'; return; }
    const wr = s.rounds ? Math.round(s.wins / s.rounds * 100) : 0;
    let run = 0; const cum = s.days.map(d => (run += d.net));
    const W = 640, H = 170, P = 26, mx = Math.max(1, ...s.days.map(d => Math.abs(d.net))), bw = (W - P * 2) / s.days.length;
    const cmin = Math.min(0, ...cum), cmax = Math.max(0, ...cum), cy = v => H - P - (v - cmin) / Math.max(1, cmax - cmin) * (H - P * 2);
    const zero = H / 2;
    const bars = s.days.map((d, i) => { const h = Math.abs(d.net) / mx * (H / 2 - P); return `<rect x="${(P + i * bw + 1).toFixed(1)}" y="${(d.net >= 0 ? zero - h : zero).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(d.net ? 1 : 0, h).toFixed(1)}" class="${d.net >= 0 ? 'up' : 'dn'}"><title>${esc(d.day)}: ${sgn(d.net)} coin, ${d.rounds} kör</title></rect>`; }).join('');
    const line = cum.map((v, i) => `${(P + i * bw + bw / 2).toFixed(1)},${cy(v).toFixed(1)}`).join(' ');
    const hmax = Math.max(1, ...s.hours);
    el.innerHTML = `<section class="cm-card"><h3>📈 Statisztikám <small>minden kaszinós kör alapján</small></h3>
      <div class="cm-kpis">
        <div><small>Lejátszott kör</small><b>${fmt(s.rounds)}</b></div>
        <div><small>Nyerési arány</small><b>${wr}%</b></div>
        <div><small>Összes tét</small><b>${fmt(s.wagered)}</b></div>
        <div><small>Nettó eredmény</small><b class="${s.net >= 0 ? 'pos' : 'neg'}">${sgn(s.net)}</b></div>
        <div><small>Legnagyobb nyerés</small><b>${s.best ? '+' + fmt(s.best.profit) : '–'}</b>${s.best ? `<span>${esc(gname(s.best.game))}</span>` : ''}</div>
        <div><small>Legnagyobb szorzó</small><b>${(+s.best_mult).toLocaleString('hu-HU')}×</b></div>
        <div><small>Kedvenc játék</small><b class="sm">${esc(gname(s.fav))}</b></div>
        <div><small>Leghosszabb nyerősorozat</small><b>${fmt(s.streak)}</b></div>
      </div></section>
      <section class="cm-card"><h3>Az elmúlt 30 nap <small>oszlop: napi eredmény · vonal: összesítve</small></h3>
        <svg class="cm-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Napi eredmény az elmúlt 30 napban">
          <line x1="${P}" x2="${W - P}" y1="${zero}" y2="${zero}" class="ax"/>${bars}<polyline points="${line}" class="cum"/>
          <text x="${P}" y="14" class="lb">${esc(s.days[0].day.slice(5).replace('-', '. '))}.</text><text x="${W - P}" y="14" class="lb" text-anchor="end">ma</text>
        </svg>
        <p class="cm-meta">30 nap összesen: <b class="${run >= 0 ? 'pos' : 'neg'}">${sgn(run)} coin</b>${s.worst ? ` · Legnagyobb bukás: <b class="neg">−${fmt(s.worst.loss)}</b> (${esc(gname(s.worst.game))})` : ''}${s.jackpots ? ` · Jackpot: <b>💰×${s.jackpots}</b>` : ''}</p>
      </section>
      <div class="cm-grid2"><section class="cm-card"><h3>Játékonként</h3><table class="cm-tbl"><thead><tr><th>Játék</th><th>Kör</th><th>Nyerés</th><th>Nettó</th><th>Legjobb</th></tr></thead><tbody>
        ${s.games.map(g => `<tr><td>${esc(gname(g.game))}</td><td>${fmt(g.rounds)}</td><td>${Math.round(g.wins / g.rounds * 100)}%</td><td class="${g.net >= 0 ? 'pos' : 'neg'}">${sgn(g.net)}</td><td>${g.best > 0 ? '+' + fmt(g.best) : '–'}</td></tr>`).join('')}
      </tbody></table></section>
      <section class="cm-card"><h3>Mikor játszol? <small>körök a nap óráiban</small></h3>
        <div class="cm-hours">${s.hours.map((n, h) => `<i style="--h:${(n / hmax * 100).toFixed(0)}%" title="${h}:00 – ${n} kör"><span>${h % 6 ? '' : h}</span></i>`).join('')}</div>
        ${s.sinks ? `<p class="cm-meta">Ritkaságokra, aukcióra és hírnévre költöttél: <b>${fmt(s.sinks)}</b> coint.</p>` : ''}
      </section></div>`;
  },

  async table(el) {
    const l = await rpc('bjt_list');
    el.innerHTML = `<section class="cm-card cm-tables"><h3>🃏 Közös Blackjack-asztal</h3>
      <p class="cm-sub">Ülj le a többiekkel egy asztalhoz, és játsszatok egyszerre ugyanaz ellen az osztó ellen. Mindenki látja a másik lapjait, sorban jöttök, 20 másodperc jut egy lépésre. A blackjack 3:2-t fizet.</p>
      <div class="cm-tblist">${l.map(t => `<div class="cm-tb ${t.id === 2 ? 'vip' : ''}"><b>${t.id === 2 ? '💎 VIP asztal' : '🟢 Seszták-asztal'}</b><small>Tét: ${fmt(t.min_bet)} – ${fmt(t.max_bet)} coin</small>
        <div class="cm-tb-pl">${t.players.length ? t.players.map(u => av(u)).join('') + `<span>${t.players.length}/5 játékos</span>` : '<span>Üres. Ülj le elsőként!</span>'}</div>
        <button class="cm-btn gold" data-table="${t.id}">Leülök</button></div>`).join('')}</div></section>`;
    el.querySelectorAll('[data-table]').forEach(b => b.addEventListener('click', () => {
      sessionStorage.setItem('bjt-table', b.dataset.table);
      closeModal();
      if (C.skin === 'casino') location.hash = 'asztal'; else location.href = 'casino.html#asztal';
    }));
  },
};

function tickCountdowns(el, onEnd) {
  every(() => {
    if (!el.isConnected) return stopTimers();
    el.querySelectorAll('[data-cd]').forEach(b => { const v = b.dataset.cd; if (new Date(v) <= Date.now() && onEnd && !b.dataset.ended) { b.dataset.ended = 1; onEnd(); } b.textContent = left(v); });
  }, 1000);
}

// ---------------------------------------------------------------- hírfolyam
export async function feedHtml(list) {
  if (!list?.length) return '<p class="cm-empty">Még csend van. Legyél te az első, aki történést csinál!</p>';
  const [ach, rare] = await Promise.all([achDefs(), rareDefs()]);
  const it = (i, h) => `<span class="cm-fi">${i}</span><p>${h}</p>`;
  const row = f => {
    const u = uname(f.user), d = f.data || {}, r = rare[d.item];
    switch (f.kind) {
      case 'bigwin': return it('💎', `${u} nagyot nyert: <b>+${fmt(d.profit)}</b> coin (${esc(String(d.mult).replace('.', ','))}×) – ${esc(gname(d.game))}`);
      case 'ach': { const a = ach[d.qid]; return it(a?.i || '🏅', `${u} megszerezte az achievementet: <b>${esc(a?.n || d.qid)}</b>`); }
      case 'level': return it('⬢', `${u} elérte a <b>${d.level}.</b> szintet`);
      case 'join': return it('👋', `${u} csatlakozott az Apexhez. Köszöntsd!`);
      case 'jackpot': return it('💰', `${u} megütötte a <b>JACKPOTOT</b>: <b>${fmt(d.amount)}</b> coin! (${esc(gname(d.game))})`);
      case 'goal': return it('🎯', `Megvan a <b>közös heti cél</b>! Aki játszott, vegye fel a jutalmát.`);
      case 'tourney': return it('🏆', `${u} <b>${d.place}.</b> lett a heti versenyen (+${fmt(d.reward)} coin)`);
      case 'kudos': return it('🙏', `${u} köszit küldött neki: ${uname(d.to)}`);
      case 'bday': return it('🎂', `${u} ma ünnepli a születésnapját! Boldog szülinapot! 🎉`);
      case 'team': return it(esc(d.emoji || '👥'), `${u} megalapította a(z) <b>${esc(d.name)}</b> csapatot`);
      case 'rare': return it(esc(r?.i || '💎'), `${u} megvette: <b>${esc(r?.n || d.item)}</b> (${fmt(d.price)} coin)`);
      case 'auction': return it('🔨', `${u} megnyerte az aukciót: <b>${esc(r?.i || '')} ${esc(r?.n || d.item)}</b> (${fmt(d.price)} coin)`);
      case 'fame': return it('⭐', `${u} felkerült a Hírességek falára: „${esc(d.text)}” (${fmt(d.amount)} coin)`);
      default: return it('•', `${u} ${esc(f.kind)}`);
    }
  };
  return `<ul class="cm-feed">${list.map(f => `<li>${row(f)}<time>${ago(f.at)}</time></li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- kaszinó lobby sáv
export async function lobbyStrip(el) {
  if (!el) return;
  const paint = async () => {
    const [g, jp, tr] = await Promise.all([rpc('cm_goal'), rpc('cm_jackpot'), rpc('cm_tourney')]);
    if (!el.isConnected) return;
    const pct = Math.min(100, g.done / g.target * 100);
    el.innerHTML = `<button type="button" class="cms-card cms-goal" data-cm="home"><small>🎯 KÖZÖS HETI CÉL</small><b>${fmt(g.done)} / ${fmt(g.target)} kör</b>
        <span class="cm-bar"><i style="width:${pct.toFixed(1)}%"></i></span><em>${g.reached ? (g.claimed ? '✅ jutalom felvéve' : '🎁 Megvan! Vedd fel a jutalmat') : `Jutalom: ${fmt(g.reward)} coin + dupla XP`}</em></button>
      <button type="button" class="cms-card cms-jp" data-cm="home"><small>💰 PROGRESSZÍV JACKPOT</small><b class="cms-jpn">${fmt(jp.amount)}</b><em>${jp.last_user ? `Legutóbb: ${esc(dn(jp.last_user))} (${fmt(jp.last_amount)})` : 'Bármelyik körrel megütheted'}</em></button>
      <button type="button" class="cms-card cms-tour" data-cm="tourney"><small>🏆 HETI VERSENY · ${left(tr.ends_at)}</small>
        ${tr.top.length ? `<ol>${tr.top.slice(0, 3).map(u => `<li>${['🥇', '🥈', '🥉'][u.place - 1]} ${esc(dn(u))} <span>${sgn(u.net)}</span></li>`).join('')}</ol>` : '<b>Még nincs nevező</b>'}
        <em>${tr.me ? `Te: ${tr.me.place}. hely` : 'Díj: 50 000 / 25 000 / 10 000'}</em></button>
      <button type="button" class="cms-card cms-more" data-cm="home"><small>🎉 KÖZÖSSÉGI TÉR</small><b>Csapatok, aukció, Hírességek fala, statisztika</b><em>Megnyitom →</em></button>`;
  };
  el.innerHTML = '<p class="cm-load">Betöltés…</p>';
  el.addEventListener('click', e => { const b = e.target.closest('[data-cm]'); if (b) openHub(b.dataset.cm); });
  try { await paint(); } catch { el.innerHTML = ''; el.hidden = true; return; }
  const iv = setInterval(() => { if (!el.isConnected) return clearInterval(iv); paint().catch(() => {}); }, 20000);
}

// ---------------------------------------------------------------- profilkártya kiegészítés
export async function cardExtras(pcard, uid) {
  if (!C?.me || !pcard) return;
  let k; try { k = await rpc('cm_card', { p_user: uid }); } catch { return; }
  if (!k || pcard.dataset.uid !== uid || pcard.hidden) return;
  const [ach, rare] = await Promise.all([achDefs(), rareDefs()]);
  const self = uid === C.me.id;
  const sec = document.createElement('div');
  sec.className = 'pc-sec cm-cx';
  const chips = [
    `<span class="cm-chip" title="Ennyi köszit kapott eddig">🙏 ${fmt(k.kudos)} köszi</span>`,
    k.team ? `<span class="cm-chip" style="--tc:${esc(k.team.color)}" title="Csapat">${esc(k.team.emoji)} ${esc(k.team.name)}</span>` : '',
    k.bday_today ? '<span class="cm-chip hot">🎂 Ma van a szülinapja!</span>' : k.birthday ? `<span class="cm-chip" title="Születésnap">🎂 ${esc(k.birthday.replace('-', '. '))}.</span>` : '',
    k.tourney_wins ? `<span class="cm-chip gold" title="Heti verseny győzelmek">🏆×${k.tourney_wins}</span>` : '',
    k.jackpots ? `<span class="cm-chip gold" title="Megütött jackpotok">💰×${k.jackpots}</span>` : '',
  ].join('');
  const achN = Object.keys(ach).length || 24;
  sec.innerHTML = `<h5>Közösség</h5><div class="cm-chips">${chips}</div>
    ${k.rare.length ? `<div class="cm-cx-row"><small>Gyűjtemény</small><span class="cm-cx-rare">${k.rare.map(id => `<i title="${esc(rare[id]?.n || id)}">${esc(rare[id]?.i || '💎')}</i>`).join('')}</span></div>` : ''}
    <div class="cm-cx-row"><small>Achievementek: ${k.ach.length}/${achN}</small><span class="cm-cx-ach">${k.ach.slice(0, 8).map(id => `<i title="${esc(ach[id]?.n || id)}">${esc(ach[id]?.i || '🏅')}</i>`).join('') || '<em>még egy sincs</em>'}</span></div>
    <div class="cm-cx-act">${self ? '' : `<button type="button" data-cmk ${k.gave_today || k.my_left <= 0 ? 'disabled' : ''} title="${k.gave_today ? 'Ma már adtál neki' : `Ma még ${k.my_left} köszit adhatsz`}">🙏 ${k.gave_today ? 'Köszi elküldve' : 'Köszi'}</button>`}
      <button type="button" data-cmgb>📖 Vendégkönyv${k.gb ? ` (${k.gb})` : ''}</button></div>`;
  const anchor = pcard.querySelector('.pc-act');
  if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(sec, anchor); else pcard.querySelector('.pc-body')?.append(sec);
  // a hosszabb kártya ne lógjon ki a képernyőből
  const r = pcard.getBoundingClientRect();
  if (!pcard.classList.contains('zoomed') && r.bottom > innerHeight - 8) pcard.style.top = Math.max(8, innerHeight - r.height - 8) + 'px';
  sec.addEventListener('click', async e => {
    e.stopPropagation();
    if (e.target.closest('[data-cmk]')) {
      const b = e.target.closest('[data-cmk]'); b.disabled = true;
      try { const r = await rpc('cm_kudos_give', { p_to: uid }); b.textContent = '🙏 Köszi elküldve'; sec.querySelector('.cm-chip').textContent = `🙏 ${fmt(r.total)} köszi`; toast(`🙏 Köszi elküldve! Ma még ${r.left} adható.`, 'ok'); }
      catch (err) { toast(esc(errMsg(err)), 'err'); }
    }
    if (e.target.closest('[data-cmgb]')) openGuestbook(uid);
  });
}

// ---------------------------------------------------------------- vendégkönyv
export async function openGuestbook(uid, user = null) {
  const box = modal('<p class="cm-load">Betöltés…</p>', 'cm-gbox');
  let u = user;
  try { if (!u) u = (await C.api.users?.())?.find(x => x.id === uid) || null; } catch {}
  const self = uid === C.me.id;
  const paint = list => {
    box.innerHTML = `<button class="cm-x" type="button" aria-label="Bezárás">✕</button><header class="cm-hd"><h2>📖 ${self ? 'A vendégkönyved' : `${esc(dn(u))} vendégkönyve`}</h2>
      <p>${self ? 'Ezt írták neked a többiek.' : 'Hagyj egy kedves üzenetet! Mindenki láthatja, aki megnézi a profilját.'}</p></header>
      <form class="cm-gbform"><textarea maxlength="300" rows="2" placeholder="${self ? 'Írhatsz te is a saját könyvedbe…' : 'Írj valami kedveset…'}" required></textarea><button class="cm-btn gold">Beírom</button></form>
      <ul class="cm-gb">${list.length ? list.map(g => `<li>${av(g.author)}<div><b style="color:${esc(g.author?.color)}">${esc(dn(g.author))}</b><time>${ago(g.created_at)}</time><p>${esc(g.content)}</p></div>${g.can_delete ? `<button class="cm-link" data-del="${g.id}" title="Törlés">🗑</button>` : ''}</li>`).join('')
        : '<p class="cm-empty">Még üres. Legyél az első, aki beleír!</p>'}</ul>`;
    box.querySelector('.cm-gbform').addEventListener('submit', async e => {
      e.preventDefault(); const t = e.target.querySelector('textarea');
      try { paint(await rpc('cm_gb_post', { p_owner: uid, p_text: t.value })); toast('📖 Beírva!', 'ok'); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    });
    box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Törlöd ezt a bejegyzést?')) return;
      try { paint(await rpc('cm_gb_delete', { p_id: +b.dataset.del }) || []); } catch (err) { toast(esc(errMsg(err)), 'err'); }
    }));
  };
  try { paint(await rpc('cm_gb_list', { p_owner: uid })); } catch (err) { box.innerHTML = `<button class="cm-x" type="button">✕</button><p class="cm-err">${esc(errMsg(err))}</p>`; }
}

// ---------------------------------------------------------------- szavazás a chatben
export const POLL_RE = /^\[poll:(\d{1,12})\]\s?/;
export const parsePoll = s => { const m = POLL_RE.exec(String(s || '')); return m ? { id: +m[1], question: String(s).slice(m[0].length) } : null; };
export const pollHtml = p => `<div class="cm-poll" data-poll="${p.id}"><b class="cm-pq">📊 ${esc(p.question)}</b><div class="cm-pl"><small>Betöltés…</small></div></div>`;
export async function createPoll(raw) {
  const parts = String(raw || '').split('|').map(s => s.trim()).filter(Boolean);
  if (parts.length < 3) throw new Error('Használat: /szavazas Kérdés? | 1. válasz | 2. válasz (legfeljebb 6 válasz)');
  const id = await rpc('cm_poll_create', { p_question: parts[0], p_options: parts.slice(1) });
  return `[poll:${id}] ${parts[0]}`;
}
const pollCache = new Map();
function paintPoll(el, p) {
  if (!p) { el.querySelector('.cm-pl').innerHTML = '<small>Ez a szavazás már nem elérhető.</small>'; return; }
  const max = Math.max(1, ...p.counts);
  el.classList.toggle('closed', p.closed);
  el.querySelector('.cm-pl').innerHTML = p.options.map((o, i) => {
    const n = p.counts[i] || 0, pct = p.total ? Math.round(n / p.total * 100) : 0, who = (p.voters?.[i] || []).join(', ');
    return `<button type="button" class="cm-po ${p.mine === i ? 'on' : ''} ${n === max && p.total ? 'lead' : ''}" data-vote="${i}" ${p.closed ? 'disabled' : ''} title="${esc(who || 'Még senki')}">
      <i style="width:${pct}%"></i><span>${p.mine === i ? '✓ ' : ''}${esc(o)}</span><em>${n} · ${pct}%</em></button>`;
  }).join('') + `<small>${p.total} szavazat · ${p.closed ? 'lezárult' : `még ${left(p.closes_at)}`} · ${esc(dn(p.author))} kérdezi</small>`;
}
async function loadPoll(el, force = false) {
  const id = +el.dataset.poll;
  if (!force && pollCache.has(id)) { paintPoll(el, pollCache.get(id)); return; }
  try { const p = await rpc('cm_poll_get', { p_id: id }); pollCache.set(id, p); paintPoll(el, p); } catch {}
}
let pollsWatched = false;
function watchPolls() {
  if (pollsWatched) return; pollsWatched = true;
  const hydrate = root => root.querySelectorAll?.('.cm-poll:not([data-h])').forEach(el => { el.dataset.h = 1; loadPoll(el); });
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.('.cm-poll') ? hydrate(n.parentElement || n) : hydrate(n))); })
    .observe(document.body, { childList: true, subtree: true });
  hydrate(document);
  document.addEventListener('click', async e => {
    const b = e.target.closest('.cm-poll [data-vote]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const el = b.closest('.cm-poll');
    try { const p = await rpc('cm_poll_vote', { p_id: +el.dataset.poll, p_choice: +b.dataset.vote }); pollCache.set(p.id, p); document.querySelectorAll(`.cm-poll[data-poll="${p.id}"]`).forEach(x => paintPoll(x, p)); }
    catch (err) { toast(esc(errMsg(err)), 'err'); }
  }, true);
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const seen = new Set();
    document.querySelectorAll('.cm-poll[data-h]:not(.closed)').forEach(el => { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && !seen.has(el.dataset.poll)) { seen.add(el.dataset.poll); loadPoll(el, true); } });
  }, 12000);
}

// ---------------------------------------------------------------- születésnap, jackpot ünneplés
async function birthdayCheck() {
  const b = await rpc('cm_bday');
  if (b.claimable) {
    const box = modal(`<div class="cm-celebrate"><span class="cm-big">🎂</span><h2>Boldog születésnapot, ${esc(dn(C.me))}!</h2>
      <p>Az egész csapat nevében: sok boldogságot! Seszták bácsi is küldött valamit…</p>
      <button class="cm-btn gold big" data-claim>🎁 ${fmt(b.gift)} coin ajándék felvétele</button></div>`, 'cm-cel');
    confetti(160);
    box.querySelector('[data-claim]').addEventListener('click', async e => {
      e.target.disabled = true;
      try { const r = await rpc('cm_bday_claim'); bal(r); confetti(200); e.target.textContent = `✅ +${fmt(r.gift)} coin a tiéd!`; setTimeout(closeModal, 2200); }
      catch (err) { toast(esc(errMsg(err)), 'err'); }
    });
    return;
  }
  const others = (b.celebrants || []).filter(u => u.id !== C.me.id), key = 'cm-bday-seen-' + new Date().toDateString();
  if (others.length && !localStorage.getItem(key)) {
    localStorage.setItem(key, 1);
    toast(`🎂 Ma ${others.map(u => esc(dn(u))).join(', ')} születésnapja van! Küldj neki egy köszit a profilkártyáján. 🙏`, '');
  }
}
async function jackpotCheck() {
  const jp = await rpc('cm_jackpot');
  if (!jp.mine || !jp.last_at) return;
  const key = 'cm-jp-seen-' + C.me.id;
  if (localStorage.getItem(key) === jp.last_at) return;
  localStorage.setItem(key, jp.last_at);
  if (Date.now() - new Date(jp.last_at).getTime() > 7 * 864e5) return;
  modal(`<div class="cm-celebrate jp"><span class="cm-big">💰</span><h2>JACKPOT!</h2><p>Megütötted a közös kasszát ${esc(gname(jp.last_game))} közben!</p>
    <b class="cm-jp-win">+${fmt(jp.last_amount)} coin</b><button class="cm-btn gold big" onclick="this.closest('.cm-ov').remove()">Seszták bácsi sír 😭</button></div>`, 'cm-cel');
  confetti(260);
  C.api.casino?.('casino_state').then(s => bal(s)).catch(() => {});
}

// ---------------------------------------------------------------- konfetti
export function confetti(n = 120) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = Object.assign(document.createElement('canvas'), { className: 'cm-confetti' });
  document.body.append(cv);
  const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; g.scale(dpr, dpr);
  const cols = ['#ffc93c', '#ff5b6e', '#3ddc97', '#4fc3ff', '#c77dff', '#ff9f43'];
  const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 4, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); }
    if (now - t0 < 3200) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
