// Felvételi harness: statikus szerver + demó módú Playwright kontextus.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { seedState, HIDE_CSS } from './seed.mjs';

export { seedState, HIDE_CSS };
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
};

export function startServer() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(REPO_ROOT, path.normalize(p));
    if (!file.startsWith(REPO_ROOT + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(buf);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(() => r())) });
  }));
}

// Látható érintésjelző (28 px, fehér, 40% opacitás), követi az egeret, kattintáskor pulzál.
export async function cursor(page) {
  await page.addInitScript(() => {
    const mk = () => {
      if (document.getElementById('__cur')) return;
      const st = document.createElement('style');
      st.textContent = '@keyframes __pulse{0%{transform:translate(-50%,-50%) scale(1)}50%{transform:translate(-50%,-50%) scale(1.7)}100%{transform:translate(-50%,-50%) scale(1)}}';
      const d = document.createElement('div');
      d.id = '__cur';
      d.style.cssText = 'position:fixed;left:-100px;top:-100px;width:28px;height:28px;border-radius:50%;background:#fff;opacity:.4;pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%)';
      document.documentElement.append(st, d);
      addEventListener('mousemove', e => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
      addEventListener('mousedown', () => { d.style.animation = 'none'; void d.offsetWidth; d.style.animation = '__pulse .35s ease-out'; }, true);
    };
    document.documentElement ? mk() : addEventListener('DOMContentLoaded', mk);
    addEventListener('DOMContentLoaded', mk);
  });
}

const ease = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const mouse = new WeakMap();

// Az egér a cél közepére simán (easeInOut) megy, majd kattint.
export async function glide(page, selector, ms = 600) {
  const loc = page.locator(selector).first();
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (!b) throw new Error('glide: nincs látható doboz: ' + selector);
  const to = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const from = mouse.get(page) || { x: to.x, y: Math.max(0, to.y - 120) };
  const steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const k = ease(i / steps);
    await page.mouse.move(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
    await page.waitForTimeout(ms / steps);
  }
  mouse.set(page, to);
  await page.mouse.down(); await page.mouse.up();
}

export async function openDemo(browser, { baseUrl, viewport, deviceScaleFactor = 1, loggedIn = false, recordDir } = {}) {
  const opts = { viewport, deviceScaleFactor, hasTouch: false };
  if (recordDir) opts.recordVideo = { dir: recordDir, size: viewport };
  const context = await browser.newContext(opts);
  const supabaseRequests = [];
  await context.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL=''; export const SUPABASE_KEY='';" }));
  await context.route(/^https?:\/\/[^/]*\.supabase\.co(\/|$)/, r => { supabaseRequests.push(r.request().url()); return r.abort(); });
  context.on('request', req => { if (/\.supabase\.co/.test(req.url()) && !supabaseRequests.includes(req.url())) supabaseRequests.push(req.url()); });

  const seed = seedState();
  await context.addInitScript(({ seed, loggedIn, css }) => {
    // csak az első betöltéskor seedelünk, hogy a böngészőbeli állapot oldalak között megmaradjon
    if (!localStorage.getItem('apex-demo-db-v2')) {
      localStorage.setItem('apex-demo-db-v2', JSON.stringify(seed.db));
      localStorage.setItem('apex-casino-demo', JSON.stringify(seed.casino));
      if (loggedIn) localStorage.setItem('apex-demo-session-v2', seed.session);
    }
    const hide = () => {
      if (document.getElementById('__hide')) return;
      const s = document.createElement('style'); s.id = '__hide'; s.textContent = css;
      document.documentElement.append(s);
      new MutationObserver(() => document.querySelectorAll('.cz-toast').forEach(t => { if (/Demó mód/.test(t.textContent)) t.setAttribute('data-demo-hidden', ''); }))
        .observe(document.documentElement, { childList: true, subtree: true });
    };
    document.documentElement ? hide() : addEventListener('DOMContentLoaded', hide);
  }, { seed, loggedIn, css: HIDE_CSS });

  const page = await context.newPage();
  await cursor(page);
  return { context, page, supabaseRequests };
}

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { return require(execSync('npm root -g').toString().trim() + '/playwright'); }
}
