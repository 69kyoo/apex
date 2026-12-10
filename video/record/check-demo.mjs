// Füstteszt: a harness demó módban, Supabase-kérés nélkül nyitja meg az oldalakat.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { startServer, openDemo } from './harness.mjs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }

const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const srv = await startServer();
const browser = await pw.chromium.launch();
try {
  const mode = p => p.evaluate(() => import('/js/backend.js').then(m => m.api.mode));
  const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && !e.hidden; }, sel);

  const out = await openDemo(browser, { baseUrl: srv.url, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, loggedIn: false });
  await out.page.goto(srv.url + '/index.html', { waitUntil: 'networkidle' });
  check(await mode(out.page) === 'demo', 'index.html: nem demó mód');
  check(!(await visible(out.page, '.demo-badge')), 'index.html: .demo-badge látszik');
  check(out.supabaseRequests.length === 0, 'index.html: supabase kérés ment');
  await out.context.close();

  const inn = await openDemo(browser, { baseUrl: srv.url, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, loggedIn: true });
  await inn.page.goto(srv.url + '/app.html', { waitUntil: 'networkidle' });
  await inn.page.waitForSelector('#chat', { state: 'visible', timeout: 10000 }).catch(() => check(false, 'app.html: #chat nem látszik'));
  check(await mode(inn.page) === 'demo', 'app.html: nem demó mód');
  check(!(await visible(inn.page, '#modePill')), 'app.html: #modePill látszik');
  check((await inn.page.locator('.topbar').innerText()).includes('apex.demo'), 'app.html: apex.demo nincs a felső sávban');
  check(inn.supabaseRequests.length === 0, 'app.html: supabase kérés ment');
  await inn.context.close();
} catch (e) { fails.push('kivétel: ' + e.message); }
await browser.close(); await srv.close();

if (fails.length) { console.error('FAIL\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('OK demo mode, 0 supabase requests');
