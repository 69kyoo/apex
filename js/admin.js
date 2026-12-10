// =====================================================================
//  APEX ADMIN — vezérlőterem: áttekintés, felhasználók, csatornák,
//  közlemények, troll központ, napló. Csak adminisztrátornak.
// =====================================================================
import { huError } from './backend.js';
import { EFFECTS, runEffect } from './troll.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => (n || '?').split(/[\s._-]+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const ago = iso => {
  if (!iso) return '—';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'épp most';
  if (s < 3600) return `${Math.floor(s / 60)} perce`;
  if (s < 86400) return `${Math.floor(s / 3600)} órája`;
  return `${Math.floor(s / 86400)} napja`;
};
const rc = c => (!c || /^#(1a202c|000|111)/i.test(c)) ? '#9fb3a8' : c;  // túl sötét szín a sötét panelen
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);

const TABS = [
  ['dash', '📊', 'Áttekintés', 'Mi történik most az Apexben.'],
  ['users', '👥', 'Felhasználók', 'Beosztások, címkék, coinok, némítás, kirúgás.'],
  ['channels', '#', 'Csatornák', 'Új csatorna, jogosultság, takarítás.'],
  ['announce', '📢', 'Közlemények', 'Rendszerüzenet, futó sáv, frissítés mindenkinél.'],
  ['troll', '😈', 'Troll központ', 'Ártalmatlan, de felejthetetlen meglepetések.'],
  ['log', '📜', 'Napló', 'Minden admin művelet nyoma.'],
];
const RIG = [['', '🎲 Normál'], ['win', '🍀 Mindig nyer'], ['lose', '💀 Mindig veszít']];
const TEMPLATES = [
  '☕ Kávészünet 10 perc múlva!', '🔁 Műszakátadás 5 perc múlva a pultnál.', '🧹 Műszak végén mindenki takarítsa le az asztalát.',
  '🍕 Ma pizza van az étkezőben. Aki lemarad, kimarad.', '🎂 Ma valakinek születésnapja van. Találd ki, kinek!',
];

let ctx, root, tab = 'dash', users = [], roles = [], target = null, testMode = false, refreshTimer;

export async function openAdmin(c) {
  ctx = c;
  if (root) { root.hidden = false; return go(tab); }
  roles = await ctx.api.roles();
  root = document.createElement('div');
  root.className = 'adm';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Admin panel');
  root.innerHTML = `
    <aside class="adm-nav">
      <div class="adm-brand"><svg viewBox="0 0 34 34" aria-hidden="true"><path d="M6 28 L17 7 L28 28" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><path d="M11 20.5 H23" stroke="currentColor" stroke-width="3"/><circle cx="17" cy="7" r="3.2" fill="#e3a15e"/></svg><div>APEX <b>ADMIN</b><small>vezérlőterem</small></div></div>
      <nav>${TABS.map(([k, i, n]) => `<button data-tab="${k}"><i>${i}</i>${n}</button>`).join('')}</nav>
      <div class="adm-foot">
        <span class="adm-live"><i></i><b id="admOnline">0</b> online</span>
        <button class="adm-close" title="Vissza az Apexbe (Esc)">← Vissza az Apexbe</button>
      </div>
    </aside>
    <main class="adm-main">
      <header class="adm-head"><div><h2 id="admTitle"></h2><p id="admSub"></p></div><span class="adm-clock" id="admClock"></span></header>
      <div class="adm-body" id="admBody"></div>
    </main>
    <div class="adm-ask" id="admAsk" hidden></div>`;
  document.body.appendChild(root);
  root.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  root.querySelector('.adm-close').addEventListener('click', close);
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); if (!$('#admAsk').hidden) $('#admAsk').hidden = true; else close(); } });
  setInterval(() => { const n = new Date(); $('#admClock').textContent = n.toLocaleTimeString('hu-HU'); $('#admOnline').textContent = online().length; }, 1000);
  go('dash');
}
function close() { root.hidden = true; clearInterval(refreshTimer); }
const $ = s => root.querySelector(s);
const online = () => [...new Map((ctx.getOnline() || []).map(p => [p.id, p])).values()];
const body = () => $('#admBody');

async function go(t) {
  tab = t; clearInterval(refreshTimer);
  const [, , name, sub] = TABS.find(x => x[0] === t);
  root.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('#admTitle').textContent = name; $('#admSub').textContent = sub;
  body().innerHTML = '<div class="adm-loading"><i></i><i></i><i></i></div>';
  body().scrollTop = 0;
  try { await VIEWS[t](); }
  catch (err) { body().innerHTML = `<div class="adm-card err"><b>Hiba:</b> ${esc(huError(err))}<p>Ha ez az első indítás, futtasd le a <code>supabase/migrations/003_admin_panel.sql</code> fájlt a Supabase SQL Editorban.</p></div>`; }
}

// ---------- kis párbeszédablak (megerősítés / szöveg bekérés) ----------
function ask({ title, text = '', input = null, value = '', confirm = 'Rendben', danger = false, word = null }) {
  return new Promise(resolve => {
    const box = $('#admAsk');
    box.innerHTML = `<form class="adm-ask-box ${danger ? 'danger' : ''}"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}
      ${input !== null || word ? `<input name="v" value="${esc(value)}" placeholder="${esc(word || input || '')}" maxlength="80" autocomplete="off">` : ''}
      <div class="row"><button type="button" class="ghost">Mégse</button><button class="go">${confirm}</button></div></form>`;
    box.hidden = false;
    const f = box.querySelector('form'), inp = f.v;
    (inp || f.querySelector('.go')).focus(); inp?.select();
    const done = v => { box.hidden = true; resolve(v); };
    f.querySelector('.ghost').onclick = () => done(null);
    box.onclick = e => { if (e.target === box) done(null); };
    f.onsubmit = e => {
      e.preventDefault();
      if (word && inp.value.trim() !== word) { inp.classList.add('bad'); inp.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 220 }); return; }
      done(inp ? inp.value : true);
    };
  });
}
function parseCoins(v) {
  if (v == null) return 0;
  const n = Math.trunc(Number(String(v).replace(/[\s.]/g, '').replace(',', '.')));
  if (!Number.isFinite(n) || n === 0) { if (String(v).trim()) ctx.toast('Adj meg egy egész számot, pl. 100000 vagy -5000.', 3200, 'err'); return 0; }
  return n;
}
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) ctx.toast(okMsg, 2600); return r ?? true; }
  catch (err) { ctx.toast(esc(huError(err)), 4000, 'err'); return false; }
}

// =====================================================================
const VIEWS = {
  // ---------------------------------------------------------- ÁTTEKINTÉS
  async dash() {
    const s = await ctx.api.admin.stats();
    const on = online();
    const max = Math.max(1, ...s.hours);
    const chaos = Math.min(100, (s.events || 0) * 7);
    const coffee = 40 + (new Date().getHours() * 7 + new Date().getMinutes()) % 60;
    const cards = [
      ['👥', 'Felhasználók', s.users], ['💬', 'Összes üzenet', s.messages], ['📅', 'Ma', s.today],
      ['🟢', 'Online most', on.length], ['🤐', 'Némítva', s.muted], ['😈', 'Troll ma', s.events || 0],
    ];
    const totalRoles = s.roles.reduce((a, r) => a + r.cnt, 0) || 1;
    const maxCh = Math.max(1, ...s.channels.map(c => c.cnt));
    body().innerHTML = `
      <div class="adm-stats">${cards.map(([i, l, v], k) => `<div class="adm-stat" style="--d:${k * 60}ms"><i>${i}</i><b data-count="${v}">0</b><span>${l}</span></div>`).join('')}</div>
      <div class="adm-grid">
        <section class="adm-card wide"><h3>Aktivitás az elmúlt 24 órában</h3>
          <div class="adm-bars">${s.hours.map((v, i) => `<div title="${v} üzenet · ${24 - i} órája" style="--h:${v / max * 100}%;--d:${i * 25}ms"><i></i></div>`).join('')}</div>
          <div class="adm-axis"><span>24 órája</span><span>12 órája</span><span>most</span></div></section>
        <section class="adm-card"><h3>Legaktívabbak</h3>
          ${s.top.length ? `<ol class="adm-top">${s.top.map((t, i) => `<li><span class="av" style="background:${t.color || '#888'}">${initials(t.username)}</span><b>${esc(t.username)}</b>${i === 0 ? ' 👑' : ''}<em>${t.cnt}</em></li>`).join('')}</ol>` : '<p class="muted">Még senki nem írt.</p>'}</section>
        <section class="adm-card"><h3>Online most</h3>
          <ul class="adm-online">${on.map(p => `<li><i></i>${esc(p.username)}<span>${esc(p.role_label || '')}</span></li>`).join('') || '<li class="muted">Senki (csak a szellemek)</li>'}</ul></section>
        <section class="adm-card"><h3>Csatornák forgalma</h3>
          ${s.channels.map(c => `<div class="adm-hbar"><span>#${esc(c.name)}</span><div><i style="width:${c.cnt / maxCh * 100}%"></i></div><em>${c.cnt}</em></div>`).join('')}</section>
        <section class="adm-card"><h3>Beosztások</h3>
          <div class="adm-stack">${s.roles.filter(r => r.cnt).map(r => `<i style="flex:${r.cnt};background:${rc(r.color)}" title="${esc(r.label)}: ${r.cnt}"></i>`).join('')}</div>
          <ul class="adm-legend">${s.roles.map(r => `<li><i style="background:${rc(r.color)}"></i>${esc(r.label)}<em>${r.cnt} · ${Math.round(r.cnt / totalRoles * 100)}%</em></li>`).join('')}</ul></section>
        <section class="adm-card"><h3>Üzemi mutatók <small>(teljesen tudományos)</small></h3>
          <div class="adm-gauge"><span>Kávészint a gépben</span><div><i style="width:${coffee}%"></i></div><em>${coffee}%</em></div>
          <div class="adm-gauge chaos"><span>Káoszindex</span><div><i style="width:${chaos}%"></i></div><em>${chaos}%</em></div>
          <div class="adm-gauge"><span>Hétfő-faktor</span><div><i style="width:${[100, 95, 40, 30, 20, 5, 0][(new Date().getDay() + 6) % 7]}%"></i></div><em>${['Kritikus', 'Magas', 'Közepes', 'Elviselhető', 'Alacsony', 'Péntek!', 'Hétvége'][(new Date().getDay() + 6) % 7]}</em></div>
        </section>
      </div>`;
    body().querySelectorAll('[data-count]').forEach(el => {
      const to = +el.dataset.count, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    refreshTimer = setInterval(() => tab === 'dash' && !root.hidden && VIEWS.dash().catch(() => {}), 20000);
  },

  // ---------------------------------------------------------- FELHASZNÁLÓK
  async users() {
    users = await ctx.api.admin.users();
    let coins = null;
    if (!ctx.api.admin.casinoBalances) ctx.toast('A coin kezeléshez frissítsd az oldalt: <b>Ctrl+F5</b> (a böngésző egy régi fájlt tárolt el).', 6000, 'err');
    else coins = await ctx.api.admin.casinoBalances().catch(err => { ctx.toast('Coin egyenlegek: ' + esc(huError(err)), 5000, 'err'); return null; });
    // „szerencse”: ki nyer / veszít mindig a kaszinóban (019_casino_rig.sql)
    const rigs = coins && ctx.api.admin.casinoRigs ? await ctx.api.admin.casinoRigs().catch(() => null) : null;
    const onIds = new Set(online().map(p => p.id));
    body().innerHTML = `
      <div class="adm-tools"><input id="uq" placeholder="🔎 Keresés felhasználónévre…" autocomplete="off"><span class="muted">${users.length} fiók</span>${coins ? '<button class="adm-btn" data-coinall title="Coin jóváírás minden fióknak">🪙 Coin mindenkinek</button>' : ''}</div>
      <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Felhasználó</th><th>Beosztás</th><th>Coin</th>${rigs ? '<th>Szerencse</th>' : ''}<th>Üzenetek</th><th>Utoljára írt</th><th>Állapot</th><th></th></tr></thead>
      <tbody>${users.map(u => {
        const muted = u.muted_until && new Date(u.muted_until) > new Date();
        return `<tr data-id="${u.id}" data-name="${esc(u.username.toLowerCase())}">
          <td><div class="adm-user"><span class="av" style="background:${u.color || '#888'}">${initials(u.username)}${onIds.has(u.id) ? '<i class="on"></i>' : ''}</span><div><b>${esc(u.username)}</b>${u.id === ctx.me.id ? ' <small class="you">te</small>' : ''}${u.title ? `<span class="chip">${esc(u.title)}</span>` : ''}<small>regisztrált: ${new Date(u.created_at).toLocaleDateString('hu-HU')}</small></div></div></td>
          <td data-l="Beosztás"><select data-act="role">${roles.map(r => `<option value="${r.key}" ${r.key === u.role ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select></td>
          <td class="num coin" data-l="Coin">${coins ? (coins[u.id] ?? 1000).toLocaleString('hu-HU') : '—'}</td>
          ${rigs ? `<td data-l="Szerencse"><select data-act="rig" class="rig ${rigs[u.id] || ''}" title="Kaszinó: mindig nyer / mindig veszít">${RIG.map(([k, l]) => `<option value="${k}" ${(rigs[u.id] || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>` : ''}
          <td class="num" data-l="Üzenetek">${u.messages}</td>
          <td data-l="Utoljára írt">${ago(u.last_message)}</td>
          <td data-l="Állapot">${muted ? `<span class="pill red" title="${new Date(u.muted_until).toLocaleString('hu-HU')}">🤐 ${new Date(u.muted_until).toLocaleString('hu-HU', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}-ig</span>` : onIds.has(u.id) ? '<span class="pill green">online</span>' : '<span class="pill">offline</span>'}</td>
          <td class="acts">
            ${coins ? '<button data-act="coins" title="Coin jóváírás vagy levonás">🪙</button>' : ''}
            <button data-act="title" title="Egyedi címke (pl. „Forrasztás nagymestere”)">🏷</button>
            <select data-act="mute" title="Némítás"><option value="">🤐</option><option value="5">5 perc</option><option value="15">15 perc</option><option value="60">1 óra</option><option value="1440">1 nap</option><option value="0">Feloldás</option></select>
            <button data-act="troll" title="Trollkodás vele">😈</button>
            <button data-act="kick" title="Kijelentkeztetés (kirúgás a munkamenetből)">👢</button>
            <button data-act="del" class="danger" title="Fiók törlése">🗑</button>
          </td></tr>`;
      }).join('')}</tbody></table></div>`;
    body().querySelector('[data-coinall]')?.addEventListener('click', async () => {
      const v = await ask({ title: '🪙 Coin mindenkinek', text: `Minden fiók (${users.length} db) ennyi coint kap. Negatív szám mindenkitől levon.`, input: 'pl. 100000', confirm: 'Jóváírás mindenkinek' });
      const n = parseCoins(v);
      if (n && await ask({ title: 'Biztos?', text: `<b>${users.length} fiók</b> mindegyike ${n > 0 ? 'kap' : 'veszít'} <b>${Math.abs(n).toLocaleString('hu-HU')}</b> coint.`, confirm: 'Igen', danger: n < 0 })
        && await act(() => ctx.api.admin.giveCoins(null, n), `🪙 Mindenki: ${n > 0 ? '+' : ''}${n.toLocaleString('hu-HU')} coin.`)) VIEWS.users();
    });
    $('#uq').addEventListener('input', e => { const q = e.target.value.toLowerCase().trim(); body().querySelectorAll('tbody tr').forEach(tr => tr.hidden = q && !tr.dataset.name.includes(q)); });
    body().querySelector('tbody').addEventListener('change', async e => {
      const tr = e.target.closest('tr'), u = users.find(x => x.id === tr.dataset.id), a = e.target.dataset.act;
      if (a === 'role') {
        const r = roles.find(x => x.key === e.target.value);
        const yes = await ask({ title: 'Beosztás módosítása', text: `<b>${esc(u.username)}</b> új beosztása: <b>${esc(r.label)}</b>?`, confirm: 'Módosítás' });
        if (!yes || !await act(() => ctx.api.admin.setRole(u.id, r.key), `✅ ${esc(u.username)} mostantól ${esc(r.label)}.`)) e.target.value = u.role; else u.role = r.key;
      }
      if (a === 'rig') {
        const m = e.target.value, was = rigs[u.id] || '';
        const ok = !m || await ask({ title: m === 'win' ? '🍀 Mindig nyer' : '💀 Mindig veszít',
          text: `<b>${esc(u.username)}</b> mostantól a kaszinó <b>minden játékában ${m === 'win' ? 'nyerni' : 'veszíteni'}</b> fog, amíg vissza nem állítod „Normál”-ra.<br>Ő ebből semmit nem lát.`,
          confirm: 'Beállítás', danger: m === 'lose' });
        if (ok && await act(() => ctx.api.admin.setRig(u.id, m), m ? `${m === 'win' ? '🍀' : '💀'} ${esc(u.username)}: ${m === 'win' ? 'mindig nyer' : 'mindig veszít'}.` : `🎲 ${esc(u.username)}: újra normál szerencse.`)) {
          rigs[u.id] = m; e.target.className = 'rig ' + m;
        } else e.target.value = was;
      }
      if (a === 'mute' && e.target.value !== '') {
        const m = +e.target.value; e.target.value = '';
        if (await act(() => ctx.api.admin.mute(u.id, m), m ? `🤐 ${esc(u.username)} lenémítva ${m} percre.` : `🗣 ${esc(u.username)} újra beszélhet.`)) VIEWS.users();
      }
    });
    body().querySelector('tbody').addEventListener('click', async e => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      const tr = b.closest('tr'), u = users.find(x => x.id === tr.dataset.id), a = b.dataset.act;
      if (a === 'title') {
        const v = await ask({ title: '🏷 Egyedi címke', text: `A chatben <b>${esc(u.username)}</b> neve mellett jelenik meg. Üresen hagyva törlődik.`, input: 'pl. Forrasztás nagymestere', value: u.title || '', confirm: 'Mentés' });
        if (v !== null && await act(() => ctx.api.admin.setTitle(u.id, v), '🏷 Címke elmentve.')) VIEWS.users();
      }
      if (a === 'coins') {
        const v = await ask({ title: '🪙 Coin jóváírás', text: `Mennyi coint kapjon <b>${esc(u.username)}</b>? Jelenleg: <b>${(coins[u.id] ?? 1000).toLocaleString('hu-HU')}</b>.<br>Negatív szám levon (0 alá nem megy).`, input: 'pl. 100000 vagy -5000', confirm: 'Jóváírás' });
        const n = parseCoins(v);
        if (n && await act(() => ctx.api.admin.giveCoins(u.id, n), `🪙 ${esc(u.username)}: ${n > 0 ? '+' : ''}${n.toLocaleString('hu-HU')} coin.`)) VIEWS.users();
      }
      if (a === 'troll') { target = u.id; go('troll'); }
      if (a === 'kick') {
        if (await ask({ title: '👢 Kirúgás', text: `<b>${esc(u.username)}</b> azonnal ki lesz jelentkeztetve minden megnyitott oldalon. (Utána újra be tud lépni.)`, confirm: 'Kirúgás', danger: true }))
          act(() => ctx.api.admin.event('kick', u.id, {}), `👢 ${esc(u.username)} kirúgva a munkamenetből.`);
      }
      if (a === 'del') {
        const ok = await ask({ title: '🗑 Fiók végleges törlése', text: `Ez <b>nem vonható vissza</b>. Az üzenetei megmaradnak „Törölt felhasználó” néven.<br>Megerősítéshez írd be: <b>${esc(u.username)}</b>`, word: u.username, confirm: 'Végleges törlés', danger: true });
        if (ok && await act(() => ctx.api.admin.deleteUser(u.id), `🗑 ${esc(u.username)} fiókja törölve.`)) VIEWS.users();
      }
    });
  },

  // ---------------------------------------------------------- CSATORNÁK
  async channels() {
    const list = await ctx.api.admin.allChannels();
    const rankOpts = v => [[0, 'Mindenki'], ...roles.filter(r => r.rank > 1).map(r => [r.rank, r.label + '-tól'])].filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i)
      .map(([k, l]) => `<option value="${k}" ${+v === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
    body().innerHTML = `
      <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Csatorna</th><th>Név</th><th>Leírás</th><th>Ki látja?</th><th>Sorrend</th><th></th></tr></thead>
      <tbody>${list.map(c => `<tr data-id="${c.id}"><td><code>#${esc(c.id)}</code></td>
        <td data-l="Név"><input name="name" value="${esc(c.name)}" maxlength="32"></td>
        <td data-l="Leírás"><input name="description" value="${esc(c.description || '')}" maxlength="80"></td>
        <td data-l="Ki látja?"><select name="min_rank">${rankOpts(c.min_rank)}</select></td>
        <td data-l="Sorrend"><input name="sort" type="number" value="${c.sort ?? 100}" style="width:70px"></td>
        <td class="acts"><button data-act="save" title="Mentés">💾</button><button data-act="clear" title="Összes üzenet törlése">🧹</button>${c.id === 'altalanos' ? '' : '<button data-act="del" class="danger" title="Csatorna törlése">🗑</button>'}</td></tr>`).join('')}</tbody></table></div>
      <form class="adm-card adm-new" id="newCh"><h3>➕ Új csatorna</h3>
        <div class="row"><input name="name" placeholder="Név (pl. karbantartás)" required maxlength="32"><input name="description" placeholder="Leírás" maxlength="80"><select name="min_rank">${rankOpts(0)}</select><button class="go">Létrehozás</button></div>
        <small class="muted">Az azonosító a névből készül: <code id="slugPrev">#…</code></small></form>`;
    const f = $('#newCh');
    f.name.addEventListener('input', () => $('#slugPrev').textContent = '#' + (slug(f.name.value) || '…'));
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const id = slug(f.name.value);
      if (id.length < 2) return ctx.toast('Adj meg egy hosszabb nevet.', 2500, 'err');
      if (await act(() => ctx.api.admin.saveChannel({ id, name: f.name.value.trim(), description: f.description.value.trim(), min_rank: f.min_rank.value, sort: (list.length + 1) * 10 }), `#${id} létrehozva.`)) VIEWS.channels();
    });
    body().querySelector('tbody').addEventListener('click', async e => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      const tr = b.closest('tr'), id = tr.dataset.id, val = n => tr.querySelector(`[name=${n}]`).value;
      if (b.dataset.act === 'save') act(() => ctx.api.admin.saveChannel({ id, name: val('name'), description: val('description'), min_rank: val('min_rank'), sort: val('sort') }), `💾 #${esc(id)} elmentve.`);
      if (b.dataset.act === 'clear' && await ask({ title: '🧹 Csatorna kitakarítása', text: `A <b>#${esc(id)}</b> összes üzenete végleg törlődik.`, confirm: 'Takarítás', danger: true }))
        act(async () => { const n = await ctx.api.admin.clearChannel(id); ctx.toast(`🧹 ${n} üzenet eltakarítva.`, 2600); });
      if (b.dataset.act === 'del' && await ask({ title: '🗑 Csatorna törlése', text: `A csatorna és <b>minden üzenete</b> végleg törlődik.<br>Megerősítéshez írd be: <b>${esc(id)}</b>`, word: id, confirm: 'Törlés', danger: true })) {
        if (await act(() => ctx.api.admin.deleteChannel(id), `#${esc(id)} törölve.`)) VIEWS.channels();
      }
    });
  },

  // ---------------------------------------------------------- KÖZLEMÉNYEK
  async announce() {
    const chans = await ctx.api.admin.allChannels();
    const cur = await ctx.api.banner().catch(() => null);
    body().innerHTML = `
      <div class="adm-grid">
        <form class="adm-card" id="annForm"><h3>📢 Rendszerüzenet a chatbe</h3>
          <p class="muted">„Apex rendszer” névvel jelenik meg, mindenkinél azonnal.</p>
          <select name="ch">${chans.map(c => `<option value="${c.id}">#${esc(c.name)}</option>`).join('')}</select>
          <textarea name="text" rows="3" maxlength="1900" placeholder="Közlemény szövege…" required></textarea>
          <div class="adm-tpl">${TEMPLATES.map(t => `<button type="button">${esc(t)}</button>`).join('')}</div>
          <button class="go">Küldés</button></form>
        <form class="adm-card" id="banForm"><h3>🎞 Futó sáv mindenki képernyőjén</h3>
          <p class="muted">A felső menü alatt fut, az újonnan belépők is látják. ${cur?.payload?.text ? `Most kint van: <b>${esc(cur.payload.text)}</b>` : 'Most nincs kint semmi.'}</p>
          <input name="text" maxlength="140" placeholder="pl. Holnap 6:00-tól leltár!" value="${esc(cur?.payload?.text || '')}">
          <div class="row"><button class="go">Kitesz</button><button type="button" class="ghost" id="banOff">Levesz</button></div></form>
        <section class="adm-card"><h3>🔄 Frissítés mindenkinél</h3>
          <p class="muted">Ha új verziót töltöttél fel, mindenki oldala újratöltődik 2 másodpercen belül.</p>
          <button class="go" id="refAll">Mindenki frissítsen</button></section>
        <section class="adm-card"><h3>🏅 Kitüntetés</h3>
          <p class="muted">Ünnepélyes „A hónap dolgozója” bejelentés konfettivel, mindenki képernyőjén.</p>
          <div class="row"><select id="medalWho"></select><button class="go" id="medalGo">Kihirdetés</button></div></section>
      </div>`;
    const f = $('#annForm');
    f.querySelector('.adm-tpl').addEventListener('click', e => { if (e.target.matches('button')) { f.text.value = e.target.textContent; f.text.focus(); } });
    f.addEventListener('submit', async e => { e.preventDefault(); if (await act(() => ctx.api.admin.announce(f.ch.value, f.text.value.trim()), '📢 Közlemény elküldve.')) f.text.value = ''; });
    const bf = $('#banForm');
    bf.addEventListener('submit', e => { e.preventDefault(); const t = bf.text.value.trim(); if (t) act(() => ctx.api.admin.event('banner', null, { text: t }), '🎞 Sáv kitéve.'); });
    $('#banOff').onclick = () => { bf.text.value = ''; act(() => ctx.api.admin.event('banner', null, { text: '' }), 'Sáv levéve.'); };
    $('#refAll').onclick = async () => { if (await ask({ title: '🔄 Frissítés mindenkinél', text: 'Mindenki oldala (a tiéd is) újratöltődik.', confirm: 'Mehet' })) act(() => ctx.api.admin.event('refresh', null, {})); };
    users = users.length ? users : await ctx.api.admin.users();
    $('#medalWho').innerHTML = users.map(u => `<option>${esc(u.username)}</option>`).join('');
    $('#medalGo').onclick = () => act(() => ctx.api.admin.event('medal', null, { name: $('#medalWho').value }), '🏅 Kihirdetve!');
  },

  // ---------------------------------------------------------- TROLL KÖZPONT
  async troll() {
    users = await ctx.api.admin.users();
    const onIds = new Set(online().map(p => p.id));
    const sorted = [...users].sort((a, b) => onIds.has(b.id) - onIds.has(a.id));
    body().innerHTML = `
      <div class="adm-card adm-target"><h3>🎯 Célpont</h3>
        <div class="chips" id="tgt"><button data-t="" class="${!target ? 'on' : ''}">🌍 Mindenki</button>${sorted.map(u => `<button data-t="${u.id}" class="${target === u.id ? 'on' : ''}"><span class="av" style="background:${u.color || '#888'}">${initials(u.username)}</span>${esc(u.username)}${onIds.has(u.id) ? '<i class="on"></i>' : ''}</button>`).join('')}</div>
        <div class="row between">
          <label class="adm-switch"><input type="checkbox" id="testMode" ${testMode ? 'checked' : ''}><span></span>🧪 Próba magamon (senki más nem látja)</label>
          <div class="row"><button class="ghost" id="calm" title="Az összes perces effekt kikapcsolása a célpontnál">🧯 Rend helyreállítása</button><button class="go chaos" id="chaos">🎲 Véletlen káosz</button></div>
        </div></div>
      <div class="adm-fx">${EFFECTS.map(fx => `<div class="fx-card" data-k="${fx.key}">
        <div class="ico">${fx.icon}</div><b>${esc(fx.name)}</b><p>${esc(fx.desc)}</p>
        ${fx.param?.options ? `<select data-p="${fx.param.name}">${fx.param.options.map(o => `<option>${o}</option>`).join('')}</select>` : ''}
        ${fx.param && !fx.param.options ? `<input data-p="${fx.param.name}" placeholder="${esc(fx.param.placeholder || '')}" maxlength="60">` : ''}
        ${fx.timed ? `<select data-p="minutes"><option value="${fx.timed}">${fx.timed} perc</option><option value="1">1 perc</option><option value="15">15 perc</option><option value="60">1 óra</option><option value="0">Kikapcsolás</option></select>` : ''}
        <button class="fire">Indítás</button></div>`).join('')}</div>`;
    $('#tgt').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      target = b.dataset.t || null;
      $('#tgt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    });
    $('#testMode').addEventListener('change', e => testMode = e.target.checked);
    const who = () => target ? users.find(u => u.id === target)?.username : 'mindenki';
    const fire = async (fx, payload, card) => {
      card?.classList.remove('fired'); void card?.offsetWidth; card?.classList.add('fired');
      if (fx.key === 'medal' && !payload.name) payload.name = target ? who() : '';
      if (testMode) { runEffect(fx.key, payload); return; }
      await act(() => ctx.api.admin.event(fx.key, target, payload), `${fx.icon} <b>${esc(fx.name)}</b> → ${esc(who())}`);
    };
    body().querySelector('.adm-fx').addEventListener('click', e => {
      const btn = e.target.closest('.fire'); if (!btn) return;
      const card = btn.closest('.fx-card'), fx = EFFECTS.find(x => x.key === card.dataset.k), payload = {};
      card.querySelectorAll('[data-p]').forEach(el => { payload[el.dataset.p] = el.dataset.p === 'minutes' ? +el.value : el.value.trim(); });
      fire(fx, payload, card);
    });
    $('#chaos').onclick = () => {
      const pool = EFFECTS.filter(f => !f.timed && f.key !== 'compliment');
      const fx = pool[Math.floor(Math.random() * pool.length)];
      const card = body().querySelector(`.fx-card[data-k="${fx.key}"]`);
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      fire(fx, fx.param?.options ? { [fx.param.name]: fx.param.options[Math.floor(Math.random() * fx.param.options.length)] } : {}, card);
    };
    $('#calm').onclick = async () => {
      for (const fx of EFFECTS.filter(f => f.timed)) testMode ? runEffect(fx.key, { minutes: 0 }) : await ctx.api.admin.event(fx.key, target, { minutes: 0 }).catch(() => {});
      ctx.toast(`🧯 Rend helyreállítva → ${esc(who())}`, 2600);
    };
  },

  // ---------------------------------------------------------- NAPLÓ
  async log() {
    const rows = await ctx.api.admin.log();
    body().innerHTML = `<div class="adm-tools"><span class="muted">Az utolsó ${rows.length} admin művelet.</span><button class="ghost" id="logRef">↻ Frissítés</button></div>
      <ul class="adm-log">${rows.map(r => `<li><time title="${new Date(r.created_at).toLocaleString('hu-HU')}">${ago(r.created_at)}</time><b>${esc(r.actor_name)}</b><span class="act">${esc(r.action)}</span><span>${esc(r.detail || '')}</span></li>`).join('') || '<li class="muted">Még üres. Ideje csinálni valamit. 😈</li>'}</ul>`;
    $('#logRef').onclick = () => VIEWS.log();
  },
};
