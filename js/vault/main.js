// =====================================================================
//  APEX // VAULT — adminisztrátori vezérlőközpont
//  FONTOS: a felület elrejtése nem védelem. Minden adatot és műveletet a
//  szerver véd (require_admin a vault_* és admin_* függvényekben, 027).
//  Ha valaki nem admin, a szerver nem ad adatot, és a kapu sem nyílik ki.
// =====================================================================
import { api, huError } from '../backend.js';
import { createScene } from './scene.js';
import { holdToConfirm, countUp, burst, esc, fmtN, ago, elastic } from '../ui/fx.js';
import { miiSvg, miiOf } from '../mii.js';
import { GAME_LABEL } from '../stats.js';
import { mountNotifications } from '../notify.js';

const $ = (s, el = document) => el.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const main = $('#vMain'), drawer = $('#vDrawer');
const KIND_LABEL = { daily: 'Napi bónusz', admin: 'Admin jóváírás', gift: 'Ajándék', freespin: 'Ingyen pörgetés', pay_in: 'Kapott utalás', pay_out: 'Küldött utalás', troll: 'Troll bolt', cosm: 'Kozmetika', mii: 'Mini-én bolt', av3d: '3D avatar bolt', levelup: 'Szintlépés', quest: 'Küldetés', ach: 'Achievement', pay: 'Utalás' };
const gname = g => GAME_LABEL[g] || KIND_LABEL[g] || g;
const hm = iso => new Date(iso).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dt = iso => iso ? new Date(iso).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';
const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtN(Math.abs(n));
function avatar(p, size = 28) {
  const m = miiOf(p);
  if (m) return `<span class="v-av" style="width:${size}px;height:${size}px">${miiSvg(m, { size })}</span>`;
  if (p?.avatar_url) return `<span class="v-av" style="width:${size}px;height:${size}px"><img src="${esc(p.avatar_url)}" alt=""></span>`;
  return `<span class="v-av" style="width:${size}px;height:${size}px;background:${esc(p?.color || '#00ffd0')}">${esc(Array.from(p?.display_name || p?.username || '?')[0].toUpperCase())}</span>`;
}
function toast(msg, err = false) {
  const t = document.createElement('div'); t.className = 'v-toast' + (err ? ' err' : ''); t.innerHTML = msg;
  $('#vToasts').append(t); setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 320); }, 3800);
}
async function act(fn, ok) {
  try { const r = await fn(); if (ok) toast('✓ ' + ok); burst(innerWidth - 120, innerHeight - 90, { count: 16, shape: 'spark', colors: ['#00ffd0', '#5de9ff', '#ffffff'] }); return r; }
  catch (err) { toast('✗ ' + esc(huError(err)), true); throw err; }
}

// ---------------------------------------------------------------- kapu
const term = $('#term');
async function type(line, cls = '') {
  const span = document.createElement('span'); if (cls) span.className = cls; term.append(span);
  for (const ch of line) { span.textContent += ch; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await sleep(9 + Math.random() * 14); }
  term.append('\n');
}
const me = await api.me().catch(() => null);
if (!me) { location.replace('index.html'); throw new Error('nincs belépve'); }
const scene = await createScene($('#world'), { quality: innerWidth < 720 ? .5 : 1 }).catch(() => null);
await type('> APEX//VAULT v2.7 — biztonságos csatorna nyitása…');
await type(`> azonosító: @${me.username}`);
await type('> jogosultság ellenőrzése a szerveren (require_admin)…');
let overview0;
try { overview0 = await api.rpc('vault_overview'); }
catch (err) {
  await type('> HOZZÁFÉRÉS MEGTAGADVA.', 'err');
  $('#gate').classList.add('denied');
  term.insertAdjacentHTML('afterend', `<div class="v-denied"><p>${/does not exist|could not find/i.test(err?.message || '') ? 'A Vault adatbázisa még nincs beállítva (supabase/migrations/027_admin_vault.sql).' : 'Ez a terület csak adminisztrátoroknak érhető el. A kísérlet nem módosított semmit.'}</p><a href="casino.html">← Vissza a kaszinóba</a></div>`);
  scene?.alert(1);
  throw new Error('nincs jogosultság');
}
await type('> HOZZÁFÉRÉS ENGEDÉLYEZVE. Üdv a Vaultban, szellem.', 'ok');
await sleep(350);
document.body.classList.remove('vb-boot');
$('#vGhost b').textContent = me.username;
$('#vConn').textContent = api.mode === 'demo' ? 'demó adatok' : 'élő kapcsolat';
$('.v-dot') || $('.v-status').insertAdjacentHTML('afterbegin', '<i class="v-dot"></i>');
$('.v-dot').classList.add('on');
setInterval(() => { $('#vClock').textContent = new Date().toLocaleTimeString('hu-HU'); }, 1000);
mountNotifications({ api, me, skin: 'vault', host: $('#vRight'), before: $('#vGhost') });

// ---------------------------------------------------------------- élő adatfolyam (monitor) → futószalag + 3D csóvák
let lastRound = null, monitor = null;
async function pollMonitor() {
  try {
    monitor = await api.rpc('vault_monitor');
    const rounds = monitor.rounds || [];
    const fresh = lastRound == null ? [] : rounds.filter(r => r.created_at > lastRound);
    if (rounds[0]) lastRound = rounds[0].created_at;
    fresh.slice(0, 20).forEach((r, i) => setTimeout(() => scene?.pulse(r.payout > r.bet, r.bet), i * 140));
    scene?.setUsers(monitor.active || []);
    if ((monitor.errors || []).some(e => Date.now() - new Date(e.created_at) < 60000)) scene?.alert(.6);
    const items = rounds.slice(0, 16).map(r => { const d = r.payout - r.bet; return `<span>${hm(r.created_at)} <b>${esc(r.display_name || r.username)}</b> · ${esc(gname(r.game))} <i class="${d >= 0 ? 'w' : 'l'}">${sign(d)}</i></span>`; });
    if (items.length) $('#vTicker').innerHTML = items.join('') + items.join('');
    if (cur === 'monitor') paintMonitor(false);
  } catch {}
}
pollMonitor(); setInterval(() => { if (document.visibilityState === 'visible') pollMonitor(); }, 7000);

// ---------------------------------------------------------------- modulok
let cur = 'overview';
const MODS = { overview, games, users, economy, monitor: () => paintMonitor(true), broadcast, audit };
function go(mod) {
  if (!MODS[mod]) return;
  cur = mod;
  document.querySelectorAll('.v-rail [data-mod]').forEach(b => b.dataset.mod === mod ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  closeDrawer();
  MODS[mod]();
  main.scrollTop = 0;
}
$('.v-rail').addEventListener('click', e => { const b = e.target.closest('[data-mod]'); if (b) go(b.dataset.mod); });
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  const k = Number(e.key); if (k >= 1 && k <= 7) go(Object.keys(MODS)[k - 1]);
  if (e.key === 'Escape') closeDrawer();
});
// panelek finoman a kurzor felé dőlnek
main.addEventListener('pointermove', e => { const p = e.target.closest('.v-panel'); if (!p) return; const r = p.getBoundingClientRect(); p.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 3 + 'deg'); p.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 3 + 'deg'); });
main.addEventListener('pointerout', e => { const p = e.target.closest('.v-panel'); if (p && !p.contains(e.relatedTarget)) { p.style.setProperty('--rx', '0deg'); p.style.setProperty('--ry', '0deg'); } });
const mod = (title, sub, body, actions = '') => { main.innerHTML = `<section class="v-mod"><header class="v-h"><h1>${title}</h1><p>${sub}</p>${actions ? `<div class="v-act">${actions}</div>` : ''}</header>${body}</section>`; };

// ================================================================ 1. ÁTTEKINTÉS
let overviewData = overview0;
async function overview() {
  mod('<b>◎</b> Áttekintés', 'a kaszinó állapota · utolsó 24 óra', '<div class="v-empty">Adatok betöltése…</div>', '<button type="button" class="v-btn" data-r>↻ Frissítés</button>');
  try { overviewData = await api.rpc('vault_overview'); } catch (e) { toast(esc(huError(e)), true); }
  const o = overviewData; if (cur !== 'overview') return;
  const edge = o.wagered_24h ? (1 - o.paid_24h / o.wagered_24h) * 100 : 0, maxH = Math.max(1, ...o.hours.map(h => h.rounds));
  mod('<b>◎</b> Áttekintés', 'a kaszinó állapota · utolsó 24 óra', `
    <div class="v-grid v-g4">
      ${kpi('Felhasználók', o.users, `${fmtN(o.active_15m)} aktív most · ${fmtN(o.active_24h)} ma`)}
      ${kpi('Coin a forgalomban', o.supply, `${fmtN(o.wallets)} tárca`)}
      ${kpi('Körök (24 ó)', o.rounds_24h, `${fmtN(o.players_24h)} játékos`)}
      ${kpi('Megforgatott tét (24 ó)', o.wagered_24h, `ház eredménye: ${sign(o.wagered_24h - o.paid_24h)} (${edge.toFixed(1)}%)`, edge < 0 ? 'down' : 'up')}
      ${kpi('Üzenetek (24 ó)', o.messages_24h, `${fmtN(o.notifs_24h)} értesítés kiküldve`)}
      ${kpi('Kliens hibák (24 ó)', o.errors_24h, o.errors_24h ? 'nézd meg a Monitorban' : 'minden rendben', '', o.errors_24h > 5)}
      ${kpi('Kitiltva', o.banned, 'aktív kaszinó-kitiltás')}
      ${kpi('Tesztmódban', o.rigged, 'játékos szerencse-beállítással')}
    </div>
    <div class="v-grid v-g21">
      <div class="v-panel"><h3>Körök óránként <small>utolsó 24 óra</small></h3><div class="v-bars">${o.hours.map((h, i) => `<i style="--h:${(h.rounds / maxH * 100).toFixed(1)}%;--i:${i}" title="${h.rounds} kör · ${fmtN(h.wagered)} tét"></i>`).join('')}</div><div class="v-axis"><span>−24 ó</span><span>−12 ó</span><span>most</span></div></div>
      <div class="v-panel"><h3>Legnagyobb nyerés (24 ó)</h3>${o.biggest_24h ? `<div class="v-kpi"><b style="color:var(--v-gr)">+${fmtN(o.biggest_24h.profit)}</b><em>${esc(o.biggest_24h.display_name || o.biggest_24h.username)} · ${esc(gname(o.biggest_24h.game))} · ${fmtN(o.biggest_24h.bet)} tétből · ${ago(o.biggest_24h.created_at)}</em></div>` : '<div class="v-empty">Ma még nem volt nyerés.</div>'}
        <h3 style="margin-top:18px">Legutóbbi admin műveletek</h3><ul class="v-feed">${(o.log || []).map(l => `<li><time>${hm(l.created_at)}</time><span>${esc(l.action)} · ${esc(l.detail || '')}</span><span class="v-tag">${esc(l.actor || '?')}</span></li>`).join('') || '<li><span></span><span>Nincs még bejegyzés.</span></li>'}</ul></div>
    </div>
    <div class="v-panel"><h3>Játékok teljesítménye <small>visszafizetési arány (RTP) = kifizetés / tét</small></h3><div class="v-scroll"><table class="v-tbl"><thead><tr><th>Játék</th><th>Állapot</th><th class="num">Körök</th><th class="num">Játékos</th><th class="num">Tét</th><th class="num">Kifizetés</th><th class="num">RTP 24 ó</th><th class="num">RTP össz.</th></tr></thead><tbody>
      ${o.games.map(g => `<tr><td>${esc(gname(g.game))}</td><td>${g.enabled ? '<span class="v-tag">aktív</span>' : '<span class="v-tag red">szünetel</span>'}</td><td class="num">${fmtN(g.rounds)}</td><td class="num">${fmtN(g.players)}</td><td class="num">${fmtN(g.wagered)}</td><td class="num">${fmtN(g.paid)}</td><td class="num ${g.rtp > 100 ? 'neg' : 'pos'}">${g.rtp == null ? '–' : g.rtp + '%'}</td><td class="num">${o.rtp_all?.[g.game] != null ? o.rtp_all[g.game] + '%' : '–'}</td></tr>`).join('')}
    </tbody></table></div></div>`, '<button type="button" class="v-btn" data-r>↻ Frissítés</button>');
  main.querySelectorAll('[data-count]').forEach(el => countUp(el, Number(el.dataset.count), { from: 0, dur: 1100 }));
  main.querySelector('[data-r]').onclick = overview;
}
function kpi(label, v, sub, cls = '', warn = false) { return `<div class="v-panel v-kpi${warn ? ' warn' : ''}"><small>${label}</small><b data-count="${Number(v) || 0}">0</b><em class="${cls}">${sub}</em></div>`; }

// ================================================================ 2. JÁTÉKOK
async function games() {
  mod('<b>⬢</b> Játékok', 'elérhetőség és téthatárok · a szerver kényszeríti ki', '<div class="v-empty">Betöltés…</div>');
  let o; try { o = await api.rpc('vault_overview'); } catch (e) { return toast(esc(huError(e)), true); }
  if (cur !== 'games') return;
  mod('<b>⬢</b> Játékok', 'elérhetőség és téthatárok · a szerver kényszeríti ki', `
    <div class="v-warn">A kikapcsolt játékban új kört senki nem indíthat (a már futó blackjack / aknamező / csirke / crash / tőzsde kör befejezhető). A téthatárt az adatbázis ellenőrzi minden körnél. Minden módosítás naplózódik.</div>
    <div class="v-games">${o.games.map(g => `
      <form class="v-panel v-game${g.enabled ? '' : ' off'}" data-game="${esc(g.game)}">
        <header><b>${esc(gname(g.game))}</b><label class="v-sw" title="Elérhető"><input type="checkbox" name="enabled" ${g.enabled ? 'checked' : ''}><i></i></label></header>
        <div class="v-gm"><div><small>Körök 24 ó</small><b>${fmtN(g.rounds)}</b></div><div><small>Tét 24 ó</small><b>${fmtN(g.wagered)}</b></div><div><small>RTP 24 ó</small><b class="${g.rtp > 100 ? 'neg' : ''}">${g.rtp == null ? '–' : g.rtp + '%'}</b></div></div>
        ${g.rtp != null ? `<div class="v-rtp" title="RTP"><i style="--w:${Math.min(100, g.rtp / 2)}%"></i></div>` : ''}
        <div class="v-row"><div class="v-field" style="flex:1"><label>Min. tét</label><input class="v-in" name="min" type="number" min="1" value="${g.min_bet || 1}"></div><div class="v-field" style="flex:1"><label>Max. tét</label><input class="v-in" name="max" type="number" min="1" placeholder="nincs" value="${g.max_bet ?? ''}"></div></div>
        <input class="v-in" name="note" placeholder="Megjegyzés (pl. karbantartás oka)" maxlength="200">
        <button type="button" class="v-btn solid" data-save>Mentés · tartsd nyomva</button>
      </form>`).join('')}</div>`);
  main.querySelectorAll('.v-game').forEach(f => {
    f.enabled.addEventListener('change', () => f.classList.toggle('off', !f.enabled.checked));
    holdToConfirm(f.querySelector('[data-save]'), { ms: f.enabled.checked ? 900 : 1400, onConfirm: () => act(() => api.rpc('vault_game_set', {
      p_game: f.dataset.game, p_enabled: f.enabled.checked, p_min: Number(f.min.value) || 1, p_max: f.max.value ? Number(f.max.value) : null, p_note: f.note.value }), `${gname(f.dataset.game)} elmentve`).catch(() => {}) });
  });
}

// ================================================================ 3. JÁTÉKOSOK
let usersCache = [];
async function users(q = '') {
  if (!main.querySelector('#vuQ')) mod('<b>◉</b> Játékosok', 'keresés, statisztika, tárca, jogosultságok, korlátozások', `
    <div class="v-panel"><div class="v-row"><input class="v-in" id="vuQ" placeholder="Keresés felhasználónévre…" style="flex:1" autocomplete="off"><span class="v-note" id="vuN"></span></div></div>
    <div class="v-panel"><div class="v-scroll" style="max-height:calc(100vh - 290px)"><table class="v-tbl"><thead><tr><th>Játékos</th><th>Beosztás</th><th class="num">Egyenleg</th><th class="num">Szint</th><th class="num">Körök</th><th>Utoljára</th><th>Állapot</th></tr></thead><tbody id="vuT"><tr><td colspan="7" class="v-empty">Betöltés…</td></tr></tbody></table></div></div>`);
  let qt; $('#vuQ').oninput = e => { clearTimeout(qt); qt = setTimeout(() => users(e.target.value), 220); };
  try { usersCache = await api.rpc('vault_users', { p_query: q, p_limit: 300 }); } catch (e) { return toast(esc(huError(e)), true); }
  const roles = await api.roles();
  $('#vuN').textContent = `${usersCache.length} találat`;
  $('#vuT').innerHTML = usersCache.map(u => {
    const r = roles.find(x => x.key === u.role), banned = u.casino_banned_until && new Date(u.casino_banned_until) > new Date(), muted = u.muted_until && new Date(u.muted_until) > new Date();
    return `<tr class="click" data-u="${esc(u.id)}"><td><span class="v-who">${avatar(u)}<span><b>${esc(u.display_name || u.username)}</b><br><small class="v-note">@${esc(u.username)}</small></span></span></td>
      <td><span class="v-tag ${r?.rank >= 9 ? 'gold' : ''}">${esc(r?.label || u.role)}</span></td><td class="num">${fmtN(u.balance)}</td><td class="num">${u.level || 1}</td><td class="num">${fmtN(u.rounds)}</td>
      <td class="v-note">${u.last_seen_at ? ago(u.last_seen_at) : '–'}</td>
      <td>${banned ? '<span class="v-tag red">kitiltva</span> ' : ''}${muted ? '<span class="v-tag red">némítva</span> ' : ''}${u.rig ? `<span class="v-tag vi">teszt: ${u.rig === 'win' ? 'nyer' : 'veszít'}</span>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="7" class="v-empty">Nincs találat.</td></tr>';
}
main.addEventListener('click', e => { const tr = e.target.closest('tr[data-u]'); if (tr) openUser(tr.dataset.u); });

async function openUser(id) {
  drawer.innerHTML = '<div class="v-empty">Betöltés…</div>'; drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
  let d; try { d = await api.rpc('vault_user', { p_user: id }); } catch (e) { drawer.innerHTML = `<div class="v-empty">${esc(huError(e))}</div>`; return; }
  const p = d.profile, s = d.stats, roles = await api.roles();
  const banned = p.casino_banned_until && new Date(p.casino_banned_until) > new Date();
  drawer.innerHTML = `
    <header class="v-dh">${avatar({ ...p, mii: p.mii }, 56)}<div><b>${esc(p.display_name || p.username)}</b><small>@${esc(p.username)} · ${esc(roles.find(r => r.key === p.role)?.label || p.role)} · ${s.level || 1}. szint · tag ${dt(p.created_at)} óta</small></div><button type="button" class="v-x" aria-label="Bezárás">×</button></header>
    <div class="v-db">
      <div class="v-grid v-g4">
        <div class="v-kpi"><small>Egyenleg</small><b>${fmtN(s.balance)}</b></div>
        <div class="v-kpi"><small>Nettó</small><b class="${s.net >= 0 ? '' : 'neg'}" style="color:${s.net >= 0 ? 'var(--v-gr)' : 'var(--v-rd)'}">${sign(s.net)}</b></div>
        <div class="v-kpi"><small>Körök</small><b>${fmtN(s.rounds)}</b><em>${s.win_rate}% nyerés</em></div>
        <div class="v-kpi"><small>Legnagyobb nyerés</small><b>${s.biggest_win ? '+' + fmtN(s.biggest_win.amount) : '–'}</b><em>${s.biggest_win ? esc(gname(s.biggest_win.game)) : ''}</em></div>
      </div>
      <p class="v-note">Utoljára aktív: ${d.activity?.last_seen_at ? dt(d.activity.last_seen_at) + (d.activity.last_where ? ` (${esc(d.activity.last_where)})` : '') : '–'} · üzenetek: ${fmtN(d.messages?.channel)} csatorna, ${fmtN(d.messages?.dm)} privát</p>
      <div class="v-acts">
        <div class="v-act-card"><b>🪙 Coin jóváírás / levonás</b><div class="v-row"><input class="v-in" id="vaAmt" type="number" placeholder="pl. 5000 vagy -2000" style="flex:1"><button type="button" class="v-btn gold" id="vaGive">Tartsd nyomva</button></div></div>
        <div class="v-act-card"><b>🎖 Beosztás</b><div class="v-row"><select class="v-in" id="vaRole" style="flex:1">${roles.map(r => `<option value="${esc(r.key)}" ${r.key === p.role ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select><button type="button" class="v-btn" id="vaRoleB">Mentés</button></div></div>
        <div class="v-act-card"><b>🤐 Chat-némítás</b><div class="v-row"><select class="v-in" id="vaMute" style="flex:1"><option value="0">Feloldás</option><option value="10">10 perc</option><option value="60" selected>1 óra</option><option value="1440">1 nap</option><option value="10080">7 nap</option></select><button type="button" class="v-btn red" id="vaMuteB">Alkalmaz</button></div></div>
        <div class="v-act-card"><b>⛔ Kaszinó-kitiltás</b>${banned ? `<p class="v-note">Kitiltva eddig: ${dt(p.casino_banned_until)}${p.casino_ban_reason ? ` · ${esc(p.casino_ban_reason)}` : ''}</p>` : ''}<div class="v-row"><select class="v-in" id="vaBan" style="flex:1"><option value="60">1 óra</option><option value="1440">1 nap</option><option value="10080">7 nap</option><option value="43200">30 nap</option></select><input class="v-in" id="vaBanR" placeholder="Indok" style="flex:1.4"></div><div class="v-row"><button type="button" class="v-btn red" id="vaBanB" style="flex:1">Kitiltás · tartsd</button>${banned ? '<button type="button" class="v-btn" id="vaUnban">Feloldás</button>' : ''}</div></div>
        <div class="v-act-card"><b>🧪 Tesztmód (szerencse)</b><p class="v-note">Csak virtuális, valódi értékre nem váltható coin. Tesztelésre / kiegyensúlyozásra; minden beállítás naplózott.</p><div class="v-row"><select class="v-in" id="vaRig" style="flex:1"><option value="" ${!d.rig ? 'selected' : ''}>Normál játék</option><option value="win" ${d.rig === 'win' ? 'selected' : ''}>Mindig nyer</option><option value="lose" ${d.rig === 'lose' ? 'selected' : ''}>Mindig veszít</option></select><button type="button" class="v-btn" id="vaRigB">Tartsd nyomva</button></div></div>
        <div class="v-act-card"><b>📣 Rendszerértesítés neki</b><input class="v-in" id="vaNt" placeholder="Cím" maxlength="110"><div class="v-row"><input class="v-in" id="vaNb" placeholder="Szöveg (nem kötelező)" style="flex:1"><button type="button" class="v-btn" id="vaNtB">Küldés</button></div></div>
      </div>
      <div><h4>Tárca-előzmények (utolsó ${d.history.length})</h4><div class="v-scroll" style="max-height:300px"><table class="v-tbl"><thead><tr><th>Idő</th><th>Típus</th><th class="num">Tét / ki</th><th class="num">Be</th><th class="num">Változás</th></tr></thead><tbody>
        ${d.history.map(h => `<tr><td class="v-note">${dt(h.created_at)}</td><td>${esc(gname(h.game))}</td><td class="num">${fmtN(h.bet)}</td><td class="num">${fmtN(h.payout)}</td><td class="num ${h.delta >= 0 ? 'pos' : 'neg'}">${sign(h.delta)}</td></tr>`).join('') || '<tr><td colspan="5" class="v-empty">Nincs előzmény.</td></tr>'}</tbody></table></div></div>
      <div class="v-grid v-g2">
        <div><h4>Utalások</h4><ul class="v-feed">${(d.transfers || []).slice(0, 12).map(t => `<li><time>${dt(t.created_at).split(' ').slice(-1)}</time><span>${t.outgoing ? '→' : '←'} ${esc(t.peer || '?')}${t.note ? ` · „${esc(t.note)}”` : ''}</span><b class="${t.outgoing ? 'neg' : 'pos'}">${t.outgoing ? '−' : '+'}${fmtN(t.amount)}</b></li>`).join('') || '<li><span></span><span class="v-note">Nincs utalás.</span></li>'}</ul></div>
        <div><h4>Mini-én vásárlások</h4><ul class="v-feed">${(d.purchases || []).slice(0, 12).map(x => `<li><time>${dt(x.created_at).split(' ').slice(-1)}</time><span>${esc(x.item_id)}</span><b>−${fmtN(x.price)}</b></li>`).join('') || '<li><span></span><span class="v-note">Nincs vásárlás.</span></li>'}</ul></div>
      </div>
      <div><h4>Admin napló róla</h4><ul class="v-feed">${(d.log || []).map(l => `<li><time>${hm(l.created_at)}</time><span>${esc(l.action)} · ${esc(l.detail || '')}</span><span class="v-tag">${esc(l.actor || '?')}</span></li>`).join('') || '<li><span></span><span class="v-note">Nincs bejegyzés.</span></li>'}</ul></div>
    </div>`;
  const reload = () => { openUser(id); if (cur === 'users') users($('#vuQ')?.value || ''); };
  drawer.querySelector('.v-x').onclick = closeDrawer;
  elastic(drawer.querySelector('.v-db'));
  holdToConfirm($('#vaGive'), { ms: 1200, onConfirm: async () => { const a = Math.trunc(Number($('#vaAmt').value)); if (!a) return toast('Adj meg egy összeget.', true); await act(() => api.admin.giveCoins(id, a), `${sign(a)} coin · ${p.username}`).catch(() => {}); reload(); } });
  $('#vaRoleB').onclick = async () => { await act(() => api.admin.setRole(id, $('#vaRole').value), 'Beosztás mentve').catch(() => {}); reload(); };
  $('#vaMuteB').onclick = async () => { const m = Number($('#vaMute').value); await act(() => api.admin.mute(id, m), m ? `Némítva ${m} percre` : 'Némítás feloldva').catch(() => {}); reload(); };
  holdToConfirm($('#vaBanB'), { ms: 1400, onConfirm: async () => { await act(() => api.rpc('vault_ban', { p_user: id, p_minutes: Number($('#vaBan').value), p_reason: $('#vaBanR').value }), 'Kitiltva a kaszinóból').catch(() => {}); reload(); } });
  $('#vaUnban') && ($('#vaUnban').onclick = async () => { await act(() => api.rpc('vault_ban', { p_user: id, p_minutes: 0 }), 'Kitiltás feloldva').catch(() => {}); reload(); });
  holdToConfirm($('#vaRigB'), { ms: 1300, onConfirm: async () => { await act(() => api.admin.setRig(id, $('#vaRig').value), 'Tesztmód beállítva (naplózva)').catch(() => {}); reload(); } });
  $('#vaNtB').onclick = async () => { const t = $('#vaNt').value.trim(); if (!t) return toast('Adj meg címet.', true); await act(() => api.rpc('vault_broadcast', { p_user: id, p_title: t, p_body: $('#vaNb').value }), 'Értesítés elküldve').catch(() => {}); };
}
function closeDrawer() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }

// ================================================================ 4. GAZDASÁG
async function economy() {
  mod('<b>◈</b> Gazdaság', 'virtuális coin · pénzforrások és -nyelők · gyanús tranzakciók', '<div class="v-empty">Betöltés…</div>');
  let e; try { e = await api.rpc('vault_economy'); } catch (er) { return toast(esc(huError(er)), true); }
  if (cur !== 'economy') return;
  const B = ['< 1 000', '1 000 – 10 000', '10 000 – 100 000', '100 000 – 1 M', '1 M – 10 M', '10 M +'], dmax = Math.max(1, ...e.distribution.map(x => x.n));
  const dupN = (e.duplicates.transfers?.length || 0) + (e.duplicates.rounds?.length || 0);
  mod('<b>◈</b> Gazdaság', 'virtuális coin · pénzforrások és -nyelők · gyanús tranzakciók', `
    <div class="v-grid v-g4">
      ${kpi('Teljes coin-készlet', e.supply, `medián tárca: ${fmtN(e.median)}`)}
      ${kpi('Játékok nettója (7 nap)', e.games_net_7d, e.games_net_7d >= 0 ? 'a ház javára' : 'a játékosok javára', e.games_net_7d >= 0 ? 'up' : 'down')}
      ${kpi('Utalások (7 nap)', e.transfers_7d.sum, `${fmtN(e.transfers_7d.n)} db`)}
      ${kpi('Gyanús ismétlődés', dupN, dupN ? 'ellenőrizd lent' : 'nincs találat', '', dupN > 0)}
    </div>
    <div class="v-grid v-g2">
      <div class="v-panel"><h3>Tárcák eloszlása</h3><div class="v-dist">${e.distribution.map(x => `<div><span>${B[x.bucket]}</span><i style="--w:${(x.n / dmax * 100).toFixed(1)}%"></i><b>${fmtN(x.n)}</b></div>`).join('') || '<div class="v-empty">Nincs adat.</div>'}</div></div>
      <div class="v-panel"><h3>Források és nyelők <small>nem-játék mozgások, 7 nap</small></h3><table class="v-tbl"><thead><tr><th>Típus</th><th class="num">Db</th><th class="num">Be</th><th class="num">Ki</th><th class="num">Nettó</th></tr></thead><tbody>
        ${e.flows.map(f => `<tr><td>${esc(gname(f.kind))}</td><td class="num">${fmtN(f.n)}</td><td class="num pos">${fmtN(f.inflow)}</td><td class="num neg">${fmtN(f.outflow)}</td><td class="num ${f.net >= 0 ? 'pos' : 'neg'}">${sign(f.net)}</td></tr>`).join('') || '<tr><td colspan="5" class="v-empty">Nincs mozgás.</td></tr>'}</tbody></table></div>
    </div>
    <div class="v-grid v-g2">
      <div class="v-panel"><h3>Kozmetikai gazdaság</h3><div class="v-grid v-g3">
        <div class="v-kpi"><small>Mini-én eladás</small><b>${fmtN(e.cosmetics.mii_sold)}</b><em>${fmtN(e.cosmetics.mii_revenue)} coin</em></div>
        <div class="v-kpi"><small>Avatar bolt</small><b>${fmtN(e.cosmetics.cosm_sold)}</b><em>${fmtN(e.cosmetics.cosm_revenue)} coin</em></div>
        <div class="v-kpi"><small>Figurát használ</small><b>${fmtN(e.cosmetics.mii_users)}</b><em>játékos</em></div></div>
        <ul class="v-feed" style="margin-top:12px">${(e.cosmetics.mii_top || []).map(t => `<li><time>${esc(t.rarity)}</time><span>${esc(t.name)}</span><b>${fmtN(t.n)} db</b></li>`).join('')}</ul></div>
      <div class="v-panel"><h3>Gyanús duplikált tranzakciók <small>azonos utalás 10 mp-en belül · azonos nem-játék kör 1 mp-en belül</small></h3>
        ${dupN ? `<ul class="v-feed">${(e.duplicates.transfers || []).map(x => `<li><time>${hm(x.last_at)}</time><span>${esc(x.from_user)} → ${esc(x.to_user)} · ${fmtN(x.amount)}</span><span class="v-tag red">${x.n + 1}×</span></li>`).join('')}${(e.duplicates.rounds || []).map(x => `<li><time>${hm(x.last_at)}</time><span>${esc(x.username)} · ${esc(gname(x.game))} · ${sign(x.payout - x.bet)}</span><span class="v-tag red">${x.n + 1}×</span></li>`).join('')}</ul>` : '<div class="v-empty">✓ Nem találtunk duplikált tranzakciót.</div>'}</div>
    </div>
    <div class="v-panel"><h3>Tranzakciós napló <small>legutóbbi 80</small></h3><div class="v-scroll"><table class="v-tbl"><thead><tr><th>Idő</th><th>Ki</th><th>Típus</th><th class="num">Összeg</th></tr></thead><tbody>
      ${e.feed.map(x => `<tr><td class="v-note">${dt(x.created_at)}</td><td>${esc(x.username)}</td><td>${esc(gname(x.kind))}</td><td class="num ${x.delta >= 0 ? 'pos' : 'neg'}">${sign(x.delta)}</td></tr>`).join('')}</tbody></table></div></div>`);
  main.querySelectorAll('[data-count]').forEach(el => countUp(el, Number(el.dataset.count), { from: 0, dur: 1100 }));
}

// ================================================================ 5. MONITOR
function paintMonitor(full) {
  const m = monitor;
  if (!m) { mod('<b>◬</b> Monitor', 'élő', '<div class="v-empty">Kapcsolódás…</div>'); return; }
  if (full || !$('#vmRounds')) mod('<b>◬</b> Monitor', 'élő adatfolyam · 7 másodpercenként frissül', `
    <div class="v-grid v-g3">
      <div class="v-panel"><h3>Aktív játékosok <small>utolsó 30 perc</small></h3><ul class="v-feed" id="vmActive"></ul></div>
      <div class="v-panel"><h3>Értesítések <small>24 óra</small></h3><div id="vmNotif"></div></div>
      <div class="v-panel"><h3>Rendszeresemények</h3><ul class="v-feed" id="vmEvents"></ul></div>
    </div>
    <div class="v-grid v-g2">
      <div class="v-panel"><h3>Élő körök</h3><div class="v-scroll"><ul class="v-feed" id="vmRounds"></ul></div></div>
      <div class="v-panel"><h3>Kliens hibák <small>a játékosok böngészőjéből</small></h3><div class="v-scroll"><ul class="v-feed" id="vmErrors"></ul></div></div>
    </div>`);
  $('#vmActive').innerHTML = (m.active || []).map(u => `<li><time>${ago(u.last_seen_at)}</time><span class="v-who">${avatar(u, 20)} ${esc(u.display_name || u.username)}</span><span class="v-tag">${esc(u.last_where || '')}</span></li>`).join('') || '<li><span></span><span class="v-note">Most senki.</span></li>';
  const nk = m.notifications || {};
  $('#vmNotif').innerHTML = `<div class="v-grid v-g2"><div class="v-kpi"><small>Olvasatlan</small><b>${fmtN(nk.unread)}</b></div><div class="v-kpi"><small>Olvasási arány</small><b>${nk.read_rate ?? '–'}${nk.read_rate != null ? '%' : ''}</b></div></div><ul class="v-feed" style="margin-top:10px">${Object.entries(nk.by_kind || {}).map(([k, n]) => `<li><time>${esc(k)}</time><span></span><b>${fmtN(n)}</b></li>`).join('')}</ul>`;
  $('#vmEvents').innerHTML = (m.events || []).slice(0, 14).map(e => `<li><time>${hm(e.created_at)}</time><span>${esc(e.kind)}${e.target ? ` → ${esc(e.target)}` : ''}</span><span class="v-tag">${esc(e.by || '')}</span></li>`).join('') || '<li><span></span><span class="v-note">Nincs esemény.</span></li>';
  $('#vmRounds').innerHTML = (m.rounds || []).slice(0, 40).map(r => { const d = r.payout - r.bet; return `<li><time>${hm(r.created_at)}</time><span>${esc(r.display_name || r.username)} · ${esc(gname(r.game))} · tét ${fmtN(r.bet)}</span><b class="${d >= 0 ? 'pos' : 'neg'}" style="color:${d >= 0 ? 'var(--v-gr)' : 'var(--v-rd)'}">${sign(d)}</b></li>`; }).join('') || '<li><span></span><span class="v-note">Még nincs kör.</span></li>';
  $('#vmErrors').innerHTML = (m.errors || []).map(e => `<li><time>${hm(e.created_at)}</time><span title="${esc(e.message)}">${esc(e.page || '')}: ${esc(String(e.message).slice(0, 110))}</span><span class="v-tag red">${esc(e.username || '?')}</span></li>`).join('') || '<li><span></span><span class="v-note">✓ Nincs hiba.</span></li>';
}

// ================================================================ 6. KÖZLEMÉNY
async function broadcast() {
  const list = await api.rpc('vault_users', { p_limit: 500 }).catch(() => []);
  mod('<b>✦</b> Közlemény', 'rendszerértesítés · futó sáv · frissítés mindenkinél', `
    <div class="v-grid v-g2">
      <form class="v-panel" id="vbN"><h3>Rendszerértesítés</h3>
        <div class="v-field"><label>Kinek</label><select class="v-in" name="to"><option value="">Mindenki</option>${list.map(u => `<option value="${esc(u.id)}">${esc(u.display_name || u.username)} (@${esc(u.username)})</option>`).join('')}</select></div>
        <div class="v-field" style="margin-top:8px"><label>Cím</label><input class="v-in" name="t" maxlength="110" required></div>
        <div class="v-field" style="margin-top:8px"><label>Szöveg</label><textarea class="v-in" name="b" rows="3" maxlength="300"></textarea></div>
        <p class="v-note" style="margin:8px 0">Az értesítési központba érkezik, valós időben, minden eszközre.</p>
        <button type="button" class="v-btn solid" id="vbSend">Küldés · tartsd nyomva</button></form>
      <form class="v-panel" id="vbB"><h3>Futó sáv mindenki képernyőjén</h3>
        <div class="v-field"><label>Szöveg</label><input class="v-in" name="text" maxlength="140"></div>
        <div class="v-row" style="margin-top:10px"><button type="button" class="v-btn" id="vbOn">Kitesz</button><button type="button" class="v-btn red" id="vbOff">Levesz</button></div>
        <h3 style="margin-top:22px">Frissítés mindenkinél</h3><p class="v-note">Mindenki oldala újratöltődik (a tiéd is).</p>
        <button type="button" class="v-btn red" id="vbRef" style="margin-top:8px">Újratöltés · tartsd</button></form>
    </div>`);
  const f = $('#vbN');
  holdToConfirm($('#vbSend'), { ms: 1200, onConfirm: async () => { if (!f.t.value.trim()) return toast('Adj meg címet.', true); const n = await act(() => api.rpc('vault_broadcast', { p_user: f.to.value || null, p_title: f.t.value, p_body: f.b.value }), 'Elküldve').catch(() => 0); if (n) toast(`${n} címzett`); f.t.value = f.b.value = ''; } });
  $('#vbOn').onclick = () => { const t = $('#vbB').text.value.trim(); if (t) act(() => api.admin.event('banner', null, { text: t }), 'Sáv kitéve').catch(() => {}); };
  $('#vbOff').onclick = () => act(() => api.admin.event('banner', null, { text: '' }), 'Sáv levéve').catch(() => {});
  holdToConfirm($('#vbRef'), { ms: 1500, onConfirm: () => act(() => api.admin.event('refresh', null, {}), 'Frissítés elküldve').catch(() => {}) });
}

// ================================================================ 7. NAPLÓ
async function audit() {
  if (!monitor) await pollMonitor();
  const rows = monitor?.log || [];
  mod('<b>☰</b> Napló', 'minden admin művelet, visszakereshetően', `
    <div class="v-panel"><div class="v-row"><input class="v-in" id="vlQ" placeholder="Szűrés (művelet, admin, célpont, részlet)…" style="flex:1"><span class="v-note">${rows.length} bejegyzés</span></div></div>
    <div class="v-panel"><div class="v-scroll" style="max-height:calc(100vh - 300px)"><table class="v-tbl"><thead><tr><th>Idő</th><th>Admin</th><th>Művelet</th><th>Célpont</th><th>Részlet</th></tr></thead><tbody id="vlT"></tbody></table></div></div>`);
  const paint = q => { q = (q || '').toLowerCase(); $('#vlT').innerHTML = rows.filter(r => !q || [r.action, r.actor, r.target, r.detail].some(x => String(x || '').toLowerCase().includes(q))).map(r => `<tr><td class="v-note">${dt(r.created_at)}</td><td><span class="v-tag">${esc(r.actor || '?')}</span></td><td>${esc(r.action)}</td><td>${esc(r.target || '')}</td><td class="v-note">${esc(r.detail || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="v-empty">Nincs találat.</td></tr>'; };
  paint(''); $('#vlQ').oninput = e => paint(e.target.value);
}

go('overview');
