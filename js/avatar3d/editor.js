// =====================================================================
//  3D Avatar stúdió (avatar.html): a saját avatar megnézése körbeforgatva,
//  ingyenes testreszabás (nem, bőr, haj, arcszőrzet) és a fizetős
//  kiegészítők boltja próbafülkével. Ár, tulajdon és mentés a szerveren
//  dől el (030_avatar3d.sql: av3d_shop, av3d_buy, av3d_save).
// =====================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { api, huError } from '../backend.js';
import { buildAvatar } from './rig.js';
import { DEFAULT_AV, SKINS, HAIR_COLORS, HAIRS, FACIALS, SLOTS, ACTION_SLOTS, ITEMS, RARITY, EMOTES, normAv, fmt } from './catalog.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (msg, kind = '') => {
  const t = document.createElement('div'); t.className = 'a3-toast ' + kind; t.innerHTML = msg; $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 3600);
};

if (!(await api.session())) { location.replace('index.html'); throw new Error('nincs belépve'); }
const me = await api.me();

let shop = null, saved = null, av = null, tab = 'base', slotF = 'hat';
const owned = new Set();
const isFree = it => it.price === 0 && !it.owner_only;
const canUse = it => !it || shop.admin || owned.has(it.id) || (it.owner_only ? shop.owner : isFree(it));
const itemOf = (slot, v) => v ? shop.items.find(i => i.id === `${slot}:${v}`) : null;
const unowned = () => SLOTS.filter(([s]) => !ACTION_SLOTS.includes(s)).map(([s]) => itemOf(s, av[s])).filter(it => it && !canUse(it));
let preview = null;     // emote/tánc előnézet (nem viselet, nem mentődik)
const onlyGift = it => it.shop === false && !it.owner_only;
const giftLink = '<a class="a3-buy gift" href="casino.html#upgrader">🎄 Upgraderből / ajándékból / cserével</a>';

// ---------------------------------------------------------------- 3D színpad
const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment(); scene.environment = pmrem.fromScene(room, .04).texture; room.dispose();
scene.environmentIntensity = .55;
const camera = new THREE.PerspectiveCamera(32, 1, .05, 60);
camera.position.set(1.7, 1.6, 4.4);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.0, 0); controls.enableDamping = true; controls.dampingFactor = .08;
controls.minDistance = 1.0; controls.maxDistance = 7; controls.maxPolarAngle = Math.PI * .52;
controls.autoRotate = true; controls.autoRotateSpeed = .8;
let idleT = 0;
controls.addEventListener('start', () => { controls.autoRotate = false; idleT = 0; });

scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x3a2a4a, .9));
const key = new THREE.DirectionalLight(0xfff2e0, 2.4); key.position.set(2.5, 4, 3); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = .5; key.shadow.camera.far = 12;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1 }); key.shadow.bias = -.0005; scene.add(key);
const rimA = new THREE.PointLight(0x7c5cff, 12, 8); rimA.position.set(-2.2, 2.2, -1.6); scene.add(rimA);
const rimB = new THREE.PointLight(0x2de0c8, 9, 8); rimB.position.set(2.2, .8, -2); scene.add(rimB);

// dobogó: sötét korong, neon gyűrű, a gyári ESD-padló pöttyeivel
const podium = new THREE.Group(); scene.add(podium);
const pc = document.createElement('canvas'); pc.width = pc.height = 512; const pg = pc.getContext('2d');
pg.fillStyle = '#2a2d36'; pg.fillRect(0, 0, 512, 512);
for (let i = 0; i < 2600; i++) { pg.fillStyle = ['#3c404b', '#1c1e24', '#4b505c', '#5e636e'][i % 4]; pg.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 2); }
const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace;
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, .16, 48), new THREE.MeshStandardMaterial({ map: ptex, roughness: .7, metalness: .1 }));
disc.position.y = -.08; disc.receiveShadow = true; podium.add(disc);
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .018, 8, 96), new THREE.MeshBasicMaterial({ color: 0x8f7bff }));
ring.rotation.x = Math.PI / 2; ring.position.y = .005; podium.add(ring);
const glow = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.9, 64), new THREE.MeshBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }));
glow.rotation.x = -Math.PI / 2; glow.position.y = -.15; podium.add(glow);
// lebegő porszemek a háttérben
const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 600 }, () => (Math.random() - .5) * 12), 3)),
  new THREE.PointsMaterial({ color: 0xbfb4ff, size: .025, transparent: true, opacity: .55, depthWrite: false }));
scene.add(dust);

const rig = await buildAvatar(DEFAULT_AV);
rig.state.editor = true;
window.__a3 = { rig, camera, controls };   // hibakereséshez
scene.add(rig.root);
$('#loading').remove(); document.body.classList.remove('a3-boot');

function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement); resize();

// fókusz: fejes tárgynál ráközelít a fejre
const FOCUS = { hat: [1.6, 2.1], face: [1.6, 1.9], neck: [1.35, 2.4], back: [1.1, 3.4], hand: [.9, 2.6], feet: [.3, 2.4], aura: [1.0, 4.2], pet: [1.2, 3.6], look: [1.0, 2.0], base: [1.0, 4.6] };
let focus = null;
function focusOn(k) {
  const [y, d] = FOCUS[k] || FOCUS.base;
  focus = { y, d, back: k === 'back' };
}

let burstT = 0, spinT = 0;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
  idleT += dt; if (idleT > 8) controls.autoRotate = true;
  if (focus) {
    controls.target.y += (focus.y - controls.target.y) * Math.min(1, dt * 4);
    const off = camera.position.clone().sub(controls.target), len = off.length();
    off.setLength(len + (focus.d - len) * Math.min(1, dt * 4));
    if (focus.back) { const want = Math.atan2(off.x, off.z); const goal = Math.PI * .85; off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (goal - want) * Math.min(1, dt * 2) * (Math.abs(goal - want) > .05 ? 1 : 0)); }
    camera.position.copy(controls.target).add(off);
    if (Math.abs(focus.d - len) < .02 && Math.abs(focus.y - controls.target.y) < .01) focus = null;
  }
  if (spinT > 0) { spinT -= dt; rig.root.rotation.y += dt * 14 * Math.min(1, spinT); rig.root.position.y = Math.sin(Math.min(1, 1 - spinT / 1.2) * Math.PI) * .35; } else rig.root.position.y = 0;
  if (rig.state.emote && rig.state.emoteT > 4.5) rig.state.emote = null;
  rig.update(dt);
  ring.material.color.setHSL((t * .05) % 1, .9, .65); glow.material.color.copy(ring.material.color);
  dust.rotation.y = t * .02;
  if (burstT > 0) { burstT -= dt; }
  controls.update(); renderer.render(scene, camera);
});

// emote gombok
$('#emotes').innerHTML = EMOTES.filter(e => e[0] !== 'sit').map(([id, ic, name]) => `<button type="button" data-emote="${id}" title="${name}">${ic}<span>${name}</span></button>`).join('');
$('#emotes').addEventListener('click', e => { const b = e.target.closest('[data-emote]'); if (!b) return; rig.state.emote = b.dataset.emote; rig.state.emoteT = 0; });

// ---------------------------------------------------------------- adatok
async function load() {
  shop = await api.rpc('av3d_shop');
  owned.clear(); (shop.owned || []).forEach(i => owned.add(i));
  saved = normAv(shop.av); av = { ...saved };
  $('#bal').textContent = fmt(shop.balance);
  rig.set(av); render();
}

function chip(group, val, label, on) { return `<button type="button" class="a3-chip${on ? ' on' : ''}" data-set="${group}" data-val="${esc(val)}">${label}</button>`; }
function swatches(group, list, cur) {
  return `<div class="a3-sw">${list.map(c => `<button type="button" class="${c.toLowerCase() === (cur || '').toLowerCase() ? 'on' : ''}" style="--c:${c}" data-set="${group}" data-val="${c}" aria-label="${c}"></button>`).join('')}
    <label class="a3-pick" title="Saját szín"><input type="color" data-set="${group}" value="${cur}">🎨</label></div>`;
}

function render() {
  const b = $('#body');
  document.querySelectorAll('.a3-tabs [data-tab]').forEach(x => { x.classList.toggle('on', x.dataset.tab === tab); x.setAttribute('aria-selected', x.dataset.tab === tab); });
  if (tab === 'base') {
    b.innerHTML = `
      <h3>Karakter</h3>
      <div class="a3-gender">${chip('gender', 'm', '<i>♂</i> Férfi', av.gender === 'm')}${chip('gender', 'f', '<i>♀</i> Nő', av.gender === 'f')}</div>
      <h3>Bőrszín</h3>${swatches('skin', SKINS, av.skin)}
      <h3>Frizura</h3><div class="a3-chips">${HAIRS.map(([v, n]) => chip('hair', v, n, av.hair === v)).join('')}</div>
      <h3>Hajszín</h3>${swatches('hairColor', HAIR_COLORS, av.hairColor)}
      <h3>Arcszőrzet</h3><div class="a3-chips">${FACIALS.map(([v, n]) => chip('facial', v, n, av.facial === v)).join('')}</div>
      <p class="a3-note">Az alap kinézet mindenkinek ingyenes. A gyári munkaruha (zöld ing, ESD-jelölés, kitűző) mindenkin rajta van. 😎</p>`;
  } else {
    const slots = SLOTS.filter(([s]) => s !== 'look' || shop.owner || shop.admin);
    const items = shop.items.filter(i => i.slot === slotF && (!i.owner_only || shop.owner));
    const act = ACTION_SLOTS.includes(slotF);
    b.innerHTML = `
      <div class="a3-slots">${slots.map(([s, n, ic]) => `<button type="button" data-slot="${s}" class="${s === slotF ? 'on' : ''}${av[s] ? ' worn' : ''}" title="${n}">${ic}<span>${n}</span></button>`).join('')}</div>
      <div class="a3-grid">
        <button type="button" class="a3-card none${(act ? !preview : !av[slotF]) ? ' on' : ''}" data-item="">
          <span class="ic">${act ? '⏹️' : '🚫'}</span><b>${act ? 'Megállít' : 'Semmi'}</b><em>${act ? 'Előnézet ki' : 'Leveszed'}</em>
        </button>
        ${items.map(it => {
          const k = it.id.split(':')[1], meta = ITEMS[it.id] || {}, wearing = act ? preview === k : av[slotF] === k, has = canUse(it);
          const cnt = shop.counts?.[it.id] > 1 ? ` ×${shop.counts[it.id]}` : '';
          const price = it.owner_only ? '👑 Tulajdonosi' : has ? (shop.admin && !owned.has(it.id) ? '👑 Admin' : '✓ Megvan' + cnt) : onlyGift(it) ? '🎄 Upgrader' : `<i class="c"></i>${fmt(it.price)}`;
          return `<button type="button" class="a3-card r-${it.rarity}${wearing ? ' on' : ''}${has ? ' own' : ''}" data-item="${k}" title="${esc(meta.desc || '')}">
            <span class="ic">${meta.icon || '✨'}</span><b>${esc(it.name)}</b><small class="rar">${RARITY[it.rarity]}</small>
            ${meta.perk ? `<small class="perk">⚡ ${esc(meta.perk)}</small>` : ''}
            <em>${price}</em></button>`;
        }).join('')}
      </div>
      ${(() => { const it = itemOf(slotF, act ? preview : av[slotF]); if (!it) return act ? '<p class="a3-note">Kattints egy mozdulatra az előnézethez. A megvett emote-okat és táncokat a csarnokban a <b>B</b> gombbal (emote-kerék) használhatod. 🕺</p>' : ''; const meta = ITEMS[it.id] || {};
        return `<div class="a3-detail r-${it.rarity}"><div><b>${meta.icon || ''} ${esc(it.name)}</b><p>${esc(meta.desc || '')}</p>${meta.perk ? `<p class="perk">⚡ A csarnokban: ${esc(meta.perk)}</p>` : ''}</div>
          ${canUse(it) ? `<span class="ok">${act ? 'Megvan ✓ · csarnokban: B' : 'Felvéve ✓'}</span>` : onlyGift(it) ? giftLink : `<button type="button" class="a3-buy" data-buy="${it.id}"><i class="c"></i> Megveszem · ${fmt(it.price)}</button>`}</div>`; })()}`;
  }
  const miss = unowned();
  $('#tryon').hidden = !miss.length;
  const sv = $('#save'), dirty = JSON.stringify(av) !== JSON.stringify(saved);
  sv.disabled = !dirty || !!miss.length;
  sv.textContent = miss.length ? `Előbb vedd meg: ${miss.map(i => i.name).join(', ')}` : dirty ? 'Mentés' : 'Elmentve ✓';
}

document.querySelector('.a3-tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; focusOn(tab === 'acc' ? slotF : 'base'); render();
});
$('#body').addEventListener('click', e => {
  const s = e.target.closest('[data-slot]'); if (s) { slotF = s.dataset.slot; focusOn(slotF); render(); return; }
  const it = e.target.closest('[data-item]');
  if (it && ACTION_SLOTS.includes(slotF)) { preview = it.dataset.item || null; rig.state.emote = preview; rig.state.emoteT = 0; focusOn('base'); render(); return; }
  if (it) { av[slotF] = it.dataset.item || null; rig.set(av); focusOn(slotF); render(); return; }
  const by = e.target.closest('[data-buy]'); if (by) { buy(by.dataset.buy); return; }
  const c = e.target.closest('button[data-set]');
  if (c) {
    const g0 = av.gender; av[c.dataset.set] = c.dataset.val;
    if (c.dataset.set === 'gender' && g0 !== av.gender) {   // nemváltáskor illő alapfrizura
      if (av.gender === 'f' && av.hair === 'short') av.hair = 'long';
      if (av.gender === 'm' && av.hair === 'long') av.hair = 'short';
      if (av.gender === 'f' && av.facial !== 'none') av.facial = 'none';
    }
    rig.set(av); render();
  }
});
$('#body').addEventListener('input', e => { const c = e.target.closest('input[data-set]'); if (c) { av[c.dataset.set] = c.value; rig.set(av); } });
$('#body').addEventListener('change', e => { if (e.target.closest('input[data-set]')) render(); });

function confirmBuy(it) {
  const meta = ITEMS[it.id] || {}, m = $('#modal');
  return new Promise(res => {
    m.innerHTML = `<div class="a3-dlg r-${it.rarity}" role="dialog" aria-modal="true">
      <div class="big">${meta.icon || '✨'}</div><h2>${esc(it.name)}</h2><small class="rar">${RARITY[it.rarity]}</small>
      <p>${esc(meta.desc || '')}</p>${meta.perk ? `<p class="perk">⚡ A csarnokban: ${esc(meta.perk)}</p>` : ''}
      <div class="price"><i class="c"></i>${fmt(it.price)} coin</div>
      <p class="after">Egyenleged vásárlás után: <b>${fmt(shop.balance - it.price)}</b></p>
      <div class="btns"><button type="button" data-no>Mégse</button><button type="button" class="yes" data-yes ${shop.balance < it.price ? 'disabled' : ''}>${shop.balance < it.price ? 'Nincs elég coinod' : 'Megveszem!'}</button></div></div>`;
    m.hidden = false;
    const done = v => { m.hidden = true; m.innerHTML = ''; res(v); };
    m.onclick = e => { if (e.target === m || e.target.closest('[data-no]')) done(false); if (e.target.closest('[data-yes]')) done(true); };
    m.querySelector('[data-yes]')?.focus();
  });
}

let busy = false;
async function buy(id) {
  if (busy) return;
  const it = shop.items.find(i => i.id === id); if (!it) return;
  if (!(await confirmBuy(it))) return;
  busy = true;
  try {
    const r = await api.rpc('av3d_buy', { p_item: id, p_idem: crypto.randomUUID() });
    owned.add(id); shop.balance = r.balance; $('#bal').textContent = fmt(r.balance);
    toast(`🎉 <b>${esc(it.name)}</b> a tiéd! Ne felejts el menteni.`, 'ok');
    spinT = 1.2; rig.state.emote = 'arms'; rig.state.emoteT = 0;
    render();
  } catch (err) { toast('✗ ' + esc(huError(err)), 'err'); }
  finally { busy = false; }
}

$('#save').addEventListener('click', async () => {
  if (unowned().length) return;
  try {
    saved = normAv(await api.rpc('av3d_save', { p_av: av })); av = { ...saved };
    toast('✓ Elmentve! Így látnak a többiek is a csarnokban.', 'ok'); rig.state.emote = 'yes'; rig.state.emoteT = 0; render();
  } catch (err) { toast('✗ ' + esc(huError(err)), 'err'); }
});
$('#reset').addEventListener('click', () => { av = { ...saved }; rig.set(av); render(); });
$('#goHall').addEventListener('click', e => {
  if (JSON.stringify(av) !== JSON.stringify(saved) && !confirm('Van mentetlen változásod. Mentés nélkül indulsz a csarnokba?')) e.preventDefault();
});

try { await load(); }
catch (err) { toast('✗ ' + esc(huError(err)), 'err'); shop = { items: [], owned: [], balance: 0, admin: false, owner: false, av: DEFAULT_AV }; saved = normAv(null); av = { ...saved }; render(); }
