// Klipfelvétel: node video/record/record.mjs [név...]
// Minden klip friss böngészőt és contextet kap (demó mód, seed), a képkockákat CDP screencast
// gyűjti eszközpixel-felbontásban, időlassítás mellett (timewarp.mjs), majd ffmpeg 30 fps-es
// H.264 mp4-et készít belőlük. A klip a jelenet `mark()` hívásától indul (nincs betöltési rés).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer, openDemo, loadPlaywright, REPO_ROOT } from './harness.mjs';
import { timewarpScript } from './timewarp.mjs';
import { SCENES, DEVICES, makeApi } from './scenes.mjs';

const OUT = path.join(REPO_ROOT, 'video/public/clips');
const TMP = path.join(REPO_ROOT, 'video/out/frames');

export async function assertClean(page, supabaseRequests) {
  const bad = await page.evaluate(() => {
    const vis = e => !!e && e.isConnected && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') && e.getClientRects().length > 0;
    const out = [];
    if (vis(document.querySelector('#modePill'))) out.push('#modePill látszik');
    if ([...document.querySelectorAll('.demo-badge')].some(vis)) out.push('.demo-badge látszik');
    if ([...document.querySelectorAll('.cz-toast')].some(t => /Demó mód/.test(t.textContent) && vis(t))) out.push('demó-toast látszik');
    if (/Demó mód/.test(document.body.innerText)) out.push('„Demó mód” szöveg látszik');
    return out;
  });
  if (supabaseRequests.length) bad.push('supabase kérés: ' + supabaseRequests[0]);
  return bad;
}

function encode(frames, t0, t1, K, file) {
  // frames: [{t (s, valós), file}] időrendben; a t0 előtti utolsó kocka lesz a 0. pillanat
  let start = 0;
  for (let i = 0; i < frames.length; i++) if (frames[i].t <= t0) start = i;
  const sel = frames.slice(start).filter((f, i) => i === 0 || f.t < t1);
  const dir = path.dirname(sel[0].file);
  const lines = [];
  for (let i = 0; i < sel.length; i++) {
    const a = Math.max(sel[i].t, t0), b = i + 1 < sel.length ? sel[i + 1].t : t1;
    const d = Math.max(0, (b - a) / K);
    lines.push(`file '${path.basename(sel[i].file)}'`, `duration ${d.toFixed(6)}`);
  }
  lines.push(`file '${path.basename(sel.at(-1).file)}'`);
  const list = path.join(dir, 'list.txt');
  fs.writeFileSync(list, lines.join('\n') + '\n');
  const dur = (t1 - t0) / K;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-t', dur.toFixed(3),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-movflags', '+faststart', file]);
  return dur;
}

export function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames',
    '-show_entries', 'stream=width,height,r_frame_rate,nb_read_frames:format=duration', '-of', 'json', file]).toString());
  const s = j.streams[0];
  return { w: s.width, h: s.height, fps: s.r_frame_rate, frames: +s.nb_read_frames, dur: +j.format.duration };
}

async function recordScene(pw, srv, scene) {
  const dev = DEVICES[scene.device];
  const K = scene.K ?? dev.K;
  const browser = await pw.chromium.launch({ args: [`--force-device-scale-factor=${dev.dsf}`, '--autoplay-policy=no-user-gesture-required'] });
  const frameDir = path.join(TMP, scene.name);
  fs.rmSync(frameDir, { recursive: true, force: true }); fs.mkdirSync(frameDir, { recursive: true });
  let result;
  try {
    const { context, page, supabaseRequests } = await openDemo(browser, { baseUrl: srv.url, viewport: dev.viewport, deviceScaleFactor: dev.dsf, loggedIn: scene.loggedIn ?? true });
    await context.addInitScript(timewarpScript(K));
    if (scene.init) await scene.init(context, srv);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Animation.enable');
    const slow = () => cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / K }).catch(() => {});
    page.on('domcontentloaded', slow); page.on('load', slow);
    await slow();

    const frames = [], writes = [];
    let n = 0;
    cdp.on('Page.screencastFrame', f => {
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      const file = path.join(frameDir, `f${String(++n).padStart(6, '0')}.jpg`);
      frames.push({ t: f.metadata.timestamp, file });
      writes.push(fs.promises.writeFile(file, Buffer.from(f.data, 'base64')));
    });
    const W = Math.round(dev.viewport.width * dev.dsf), H = Math.round(dev.viewport.height * dev.dsf);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

    let t0 = null;
    const api = makeApi({ page, context, srv, K, dev, mark: () => { t0 = Date.now() / 1000; } });
    await scene.run(api);
    const t1 = Date.now() / 1000;
    await page.waitForTimeout(200);
    await cdp.send('Page.stopScreencast');
    const bad = await assertClean(page, supabaseRequests);
    await Promise.all(writes);
    await context.close();
    if (t0 == null) bad.push('a jelenet nem hívta a mark()-ot');
    if (bad.length) return { ok: false, why: bad.join('; ') };
    const file = path.join(OUT, scene.name + '.mp4');
    encode(frames, t0, t1, K, file);
    const p = probe(file);
    const realFps = frames.filter(f => f.t >= t0 && f.t <= t1).length / (t1 - t0);
    result = { ok: p.dur + 1e-3 >= scene.min, ...p, srcFps: (realFps * K).toFixed(0), file, why: p.dur < scene.min ? `rövid: ${p.dur.toFixed(2)} < ${scene.min}` : '' };
  } finally {
    await browser.close();
  }
  if (!process.env.KEEP_FRAMES) fs.rmSync(frameDir, { recursive: true, force: true });
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const want = process.argv.slice(2);
  const list = want.length ? want.map(n => SCENES.find(s => s.name === n) || (() => { throw new Error('nincs ilyen klip: ' + n); })()) : SCENES;
  fs.mkdirSync(OUT, { recursive: true });
  const pw = loadPlaywright();
  const srv = await startServer();
  let fails = 0;
  for (const scene of list) {
    let r;
    try { r = await recordScene(pw, srv, scene); } catch (e) { r = { ok: false, why: 'kivétel: ' + e.message.split('\n')[0] }; }
    if (r.ok) console.log(`OK ${scene.name} ${r.dur.toFixed(2)}s  ${r.w}x${r.h} ${scene.device} (forrás ~${r.srcFps} fps)`);
    else { fails++; console.log(`FAIL ${scene.name} ${r.why}`); }
  }
  await srv.close();
  process.exit(fails ? 1 : 0);
}
