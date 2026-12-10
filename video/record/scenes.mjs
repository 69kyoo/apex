// A klipek forgatókönyvei. Minden idő a KÉSZ klip idejében értendő (ms); a makeApi a
// timewarp K szorzójával valós időre váltja. A jelenet a `mark()` hívással jelzi a klip elejét.
import { DEMO_PASSWORD } from './seed.mjs';

export const DEVICES = {
  mobile: { viewport: { width: 430, height: 932 }, dsf: 3, K: 4 },
  desktop: { viewport: { width: 1440, height: 900 }, dsf: 2, K: 6 },
};

const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function makeApi({ page, context, srv, K, dev, mark }) {
  let pos = { x: dev.viewport.width * .62, y: dev.viewport.height * .78 };
  const now = () => performance.now();
  const api = {
    page, context, K, dev, mark,
    url: p => srv.url + p,
    wait: ms => page.waitForTimeout(ms * K),
    async goto(p, { until = 'networkidle' } = {}) { await page.goto(srv.url + p, { waitUntil: until }); await page.evaluate(() => document.fonts.ready); },
    // a lapon belül futó (virtuális idejű) várakozás, pl. animáció végére
    async box(sel) {
      const loc = page.locator(sel).first();
      await loc.waitFor({ state: 'visible', timeout: 15000 });
      const b = await loc.boundingBox();
      if (!b) throw new Error('nincs doboz: ' + sel);
      return b;
    },
    async point(target, { dx = 0, dy = 0, fx = .5, fy = .5 } = {}) {
      if (typeof target === 'string') { const b = await api.box(target); return { x: b.x + b.width * fx + dx, y: b.y + b.height * fy + dy }; }
      return { x: target.x + dx, y: target.y + dy };
    },
    // egér/ujj mozgatása easinggel, valós idő szerint pontosan ms*K alatt
    async move(target, ms = 600, opt = {}) {
      const to = await api.point(target, opt), from = { ...pos };
      const T = ms * K, t0 = now();
      for (;;) {
        const k = Math.min(1, (now() - t0) / T), e = ease(k);
        const x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e;
        await page.mouse.move(x, y);
        if (k >= 1) break;
        await page.waitForTimeout(8);
      }
      pos = to;
    },
    // ív mentén mozgás (pontlista), egyenletes sebességgel
    async path(points, ms) {
      const pts = [{ ...pos }, ...points];
      const segs = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
      const total = segs.reduce((a, b) => a + b, 0) || 1, T = ms * K, t0 = now();
      for (;;) {
        const k = Math.min(1, (now() - t0) / T);
        let d = ease(k) * total, i = 0;
        while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
        const a = pts[i], b = pts[i + 1], u = segs[i] ? Math.min(1, d / segs[i]) : 1;
        await page.mouse.move(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
        if (k >= 1) break;
        await page.waitForTimeout(8);
      }
      pos = { ...points.at(-1) };
    },
    async tap(target, ms = 550, opt = {}) {
      await api.move(target, ms, opt);
      await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
    },
    async drag(points, ms) {
      await page.mouse.down();
      await api.path(points, ms);
      await page.mouse.up();
    },
    // gépelés természetes ritmusban (60–90 ms/karakter)
    async type(text, base = 75) {
      for (const ch of text) {
        await page.keyboard.type(ch);
        const d = base + (Math.random() - .5) * 30 + (ch === ' ' ? 25 : 0);
        await page.waitForTimeout(d * K);
      }
    },
    // görgetés a lapon belül, virtuális időben (sima)
    async scroll(sel, dy, ms = 800) {
      await page.evaluate(({ sel, dy, ms }) => new Promise(res => {
        const el = sel ? document.querySelector(sel) : document.scrollingElement;
        const from = el.scrollTop, t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          el.scrollTop = from + dy * e;
          if (k < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      }), { sel, dy, ms });
    },
    async css(text) { await page.addStyleTag({ content: text }); },
  };
  return api;
}

// ---------------------------------------------------------------- seed-kiegészítések (csak a felvevő böngészőjében)
// A harness seedje után egyszer fut: apex.demo kozmetikái, és opcionálisan kaszinó-állapot.
function patch(context, { casino } = {}) {
  return context.addInitScript(({ casino }) => {
    if (localStorage.getItem('__rec_patched')) return;
    localStorage.setItem('__rec_patched', '1');
    const db = JSON.parse(localStorage.getItem('apex-demo-db-v2'));
    Object.assign(db.users.find(u => u.id === 'u-me'), { cx_name: 'name_galaxy', cx_frame: 'frame_orbit', cx_banner: 'banner_aurora', cx_badge: 'badge_star' });
    localStorage.setItem('apex-demo-db-v2', JSON.stringify(db));
    if (casino) {
      const c = JSON.parse(localStorage.getItem('apex-casino-demo'));
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
      if (casino.noDaily) Object.assign(c.w['u-me'], { last_daily: today, streak: 3 });
      if (casino.levelUp) Object.assign(c.lv['u-me'], casino.levelUp);
      localStorage.setItem('apex-casino-demo', JSON.stringify(c));
    }
  }, { casino: casino || null });
}
// Math.random sor (a demó "kollégák" válaszához): az első néhány hívás ezt kapja
function randQueue(context) {
  return context.addInitScript(() => { const r = Math.random; window.__rq = []; Math.random = () => (window.__rq.length ? window.__rq.shift() : r()); });
}
const APP_READY = async s => { await s.goto('/app.html'); await s.page.locator('#msgs .msg').first().waitFor(); await s.wait(4800); };
async function openChat(s) { await s.tap('#burger', 500); await s.wait(700); }
async function game(s, id) {
  await s.goto('/casino.html#' + id);
  await s.page.locator('.game .go').first().waitFor();
  await s.page.evaluate(() => document.querySelector('.game .go').scrollIntoView({ block: 'end' }));
  await s.wait(1500);
}
const go = '.game .go';

export const SCENES = [
  {
    name: 'login', device: 'mobile', min: 3, loggedIn: false, K: 8,
    async run(s) {
      const { page } = s;
      await s.goto('/index.html');
      await page.mouse.move(380, 120);
      await s.wait(1800);
      s.mark();
      await s.path([{ x: 300, y: 170 }, { x: 180, y: 200 }, { x: 90, y: 160 }, { x: 160, y: 120 }], 1400);
      await s.tap({ x: 250, y: 250 }, 350);
      await s.wait(400);
      await s.tap('#l-id', 600);
      await s.type('apex.demo');
      await s.wait(150);
      await s.tap('#l-pw', 450);
      await s.type(DEMO_PASSWORD, 70);
      await s.wait(200);
      await s.tap('#login .go', 500);
      await page.locator('#success').waitFor({ state: 'visible' });
      await s.wait(1300);
    },
  },
  {
    name: 'board', device: 'desktop', min: 5,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.mouse.move(900, 600);
      s.mark();
      await s.wait(300);
      await s.tap('.legend button[data-l="visual"]', 800); await s.wait(600);
      await s.tap('.legend button[data-l="visual"]', 300); await s.wait(500);
      // lassú nagyítás a C951 környékére (Ctrl+görgő), a vásznat a célon tartva
      await s.move('.cmp[data-ref="C951"]', 700);
      await page.keyboard.down('Control');
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, -100);
        await page.evaluate(() => { const c = document.querySelector('#canvas'), r = document.querySelector('.cmp[data-ref="C951"]').getBoundingClientRect(), cr = c.getBoundingClientRect(); c.scrollLeft += r.x + r.width / 2 - (cr.x + cr.width / 2); c.scrollTop += r.y + r.height / 2 - (cr.y + cr.height / 2); });
        await s.wait(180);
      }
      await page.keyboard.up('Control');
      await s.wait(400);
      await s.tap('#pen', 600); await s.wait(400);
      const b = await s.box('.cmp[data-ref="C951"]');
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2, R = Math.max(b.width, b.height) * .9;
      await s.move({ x: cx + R, y: cy }, 500);
      await s.drag(Array.from({ length: 25 }, (_, i) => { const a = (i + 1) / 24 * Math.PI * 2.1; return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R * .9 }; }), 900);
      await s.move({ x: cx + R * 1.3, y: cy + R * 2.2 }, 400);
      await s.drag([{ x: cx + R * 1.2, y: cy + R * 1.4 }, { x: cx + R * 1.0, y: cy + R * 1.1 }], 350);
      await s.wait(900);
    },
  },
  {
    name: 'chat-part', device: 'desktop', min: 3,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.keyboard.down('Control'); for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100); await page.keyboard.up('Control');
      await page.mouse.move(600, 500);
      await s.wait(600);
      s.mark();
      await s.wait(300);
      await s.move('#msgs .msg[data-id="4"] .bubble', 800);
      await s.tap('#msgs .msg[data-id="4"] .rf[data-ref="C951"]', 500);
      await s.wait(2400);
    },
  },
  {
    name: 'chat', device: 'mobile', min: 3, K: 5,
    init: async c => { await patch(c); await randQueue(c); },
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.mouse.move(250, 600);
      s.mark();
      await openChat(s);
      await s.tap('#input', 600);
      await s.type('@sz');
      await page.locator('#suggest li').first().waitFor();
      await s.wait(300);
      await s.tap('#suggest li', 400);
      await s.type('kész a J2, mehet a keret ✅'.replace('✅', ''), 70);
      await page.keyboard.insertText('✅');
      await s.wait(300);
      await page.evaluate(() => { window.__rq.push(.9, .1, .9, 0); });
      await s.tap('.send', 450);
      await s.wait(700);
      await s.move('#msgs .msg[data-id="12"] .bubble', 500);
      await s.wait(250);
      await s.tap('#msgs .msg[data-id="12"] .tools [data-react="🔥"]', 350);
      await s.move({ x: 200, y: 860 }, 500);
      await page.locator('#typing i').first().waitFor({ timeout: 20000 });
      await s.wait(1200);
      await page.locator('#msgs .msg').filter({ hasText: 'Szuper munka' }).waitFor({ timeout: 30000 });
      await s.wait(1000);
    },
  },
  {
    name: 'mvr', device: 'mobile', min: 2,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.mouse.move(300, 300);
      s.mark();
      await s.tap('.sn-tab[data-view="mvr"]', 500);
      await s.wait(400);
      await s.scroll(null, 0);
      await page.evaluate(() => document.querySelector('.mvr-checks').scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await s.wait(600);
      for (const c of ['c1', 'c2', 'c3', 'c4']) { await s.tap(`[name=${c}]`, 280); await s.wait(80); }
      await s.tap('.mvr-actions .tb-go', 450);
      await s.wait(900);
      await openChat(s);
      await s.tap('#chanBtn', 450); await s.wait(350);
      await s.tap('#chanList [data-ch="muszakatadas"]', 450);
      await page.locator('#msgs .msg').filter({ hasText: 'MVR' }).last().waitFor();
      await s.wait(1400);
    },
  },
  {
    name: 'profile', device: 'mobile', min: 2,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await openChat(s);
      await page.mouse.move(300, 400);
      s.mark();
      await s.tap('#online', 500); await s.wait(400);
      await s.tap('#onlineList li[data-uid="u-me"]', 500);
      await s.wait(2200);
      await s.tap('.pcard [data-pc="shop"]', 500);
      await s.wait(1800);
    },
  },
  {
    name: 'troll', device: 'mobile', min: 3,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.evaluate(() => { document.querySelector('#user').click(); document.querySelector('[data-act="admin"]').click(); });
      await page.locator('.adm').waitFor();
      await page.evaluate(() => document.querySelector('.adm [data-tab="troll"]').click());
      await page.locator('#testMode').waitFor({ state: 'attached' });
      await page.evaluate(() => document.querySelector('.adm-target').scrollIntoView({ block: 'start' }));
      await page.mouse.move(300, 500);
      await s.wait(700);
      s.mark();
      await s.tap('.adm-switch', 500); await s.wait(300);
      const card = k => `.fx-card[data-k="${k}"] .fire`;
      await page.evaluate(() => document.querySelector('.fx-card[data-k="call"]').scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await s.wait(500);
      await s.tap(card('call'), 450, { fx: .2 }); await s.wait(1400);
      await s.tap('.fx-call .yes', 500); await s.wait(1700);
      await page.locator('.fx-call').waitFor({ state: 'detached' });
      await page.evaluate(() => document.querySelector('.fx-card[data-k="flip"]').scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await s.wait(500);
      await s.tap(card('flip'), 450, { fx: .2 }); await s.wait(3500);
    },
  },
  {
    name: 'admin', device: 'desktop', min: 2,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      await page.mouse.move(1300, 100);
      s.mark();
      await s.tap('#user', 500); await s.wait(300);
      await s.tap('[data-act="admin"]', 450);
      await page.locator('.adm-stats').waitFor();
      await s.move({ x: 900, y: 500 }, 1500);
      await s.wait(1500);
    },
  },
  {
    name: 'casino-lobby', device: 'mobile', min: 2, K: 10,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await s.goto('/casino.html');
      await page.locator('.modal .go').waitFor();
      await page.mouse.move(330, 750);
      await s.wait(600);
      s.mark();
      await s.wait(300);
      await s.tap('.modal .go', 600);
      await s.wait(2200);
      await s.scroll(null, 700, 1400);
      await s.wait(800);
    },
  },
  {
    name: 'plinko', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) { await game(s, 'plinko'); s.mark(); for (let i = 0; i < 3; i++) { await s.tap(go, i ? 200 : 500); await s.wait(250); } await s.wait(3500); },
  },
  {
    name: 'wheel', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) {
      await game(s, 'wheel'); s.mark();
      for (const k of ['1', '5', '10']) { await s.tap(`.game [data-s="${k}"]`, 350); await s.wait(100); }
      await s.tap(go, 450); await s.wait(7000);
    },
  },
  {
    name: 'crash', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) {
      await game(s, 'crash'); s.mark();
      await s.tap(go, 500); await s.wait(2600);
      await s.tap(go, 250); await s.wait(3500);
    },
  },
  {
    name: 'avia', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) { await game(s, 'avia'); s.mark(); await s.tap(go, 500); await s.wait(8000); },
  },
  {
    name: 'roulette', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) {
      await game(s, 'roulette'); s.mark();
      await s.tap('.rt [data-type="red"]', 450); await s.wait(150);
      await s.tap('.rt [data-type="straight"][data-value="17"]', 350); await s.wait(150);
      await s.tap(go, 450); await s.wait(7000);
    },
  },
  {
    name: 'blackjack', device: 'mobile', min: 1.5, K: 10, init: c => patch(c, { casino: { noDaily: true } }),
    async run(s) {
      const { page } = s;
      await game(s, 'blackjack'); s.mark();
      await s.tap('[data-a="deal"]', 500); await s.wait(1800);
      if (await page.locator('[data-a="stand"]').isEnabled()) { await s.tap('[data-a="stand"]', 450); }
      await s.wait(2500);
    },
  },
  {
    name: 'levelup', device: 'mobile', min: 2, K: 10,
    // 38. szintre lépés jutalma függőben: a lobbi betöltésekor ünnepel, utána küldetések
    init: c => patch(c, { casino: { noDaily: true, levelUp: { level: 38, xp: 518640, events: [{ level: 38, reward: 19000 }] } } }),
    async run(s) {
      const { page } = s;
      await page.goto(s.url('/casino.html'), { waitUntil: 'domcontentloaded' });
      await page.locator('.lvup').waitFor({ timeout: 30000 });
      await page.mouse.move(300, 700);
      s.mark();
      await s.wait(3800);
      await page.locator('.lvup').waitFor({ state: 'detached', timeout: 60000 });
      await s.wait(300);
      await page.evaluate(() => document.getElementById('kuldetesek').scrollIntoView({ behavior: 'smooth', block: 'start' }));
      await s.wait(1600);
      await s.scroll(null, 900, 1600);
      await s.wait(600);
    },
  },
  {
    name: 'secrets', device: 'desktop', min: 1.5,
    init: c => patch(c),
    async run(s) {
      const { page } = s;
      await APP_READY(s);
      // a tippek ne legyenek olvashatók
      await s.css('.secrets li:not(.got) span{filter:blur(6px)}');
      await page.mouse.move(700, 400);
      s.mark();
      await s.wait(300);
      await page.keyboard.press('?');
      await s.wait(2400);
    },
  },
];
