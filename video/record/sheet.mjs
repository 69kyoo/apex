// Kontaktlap: minden klip közepéről egy kocka, rácsba (video/out/clips-sheet.png)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from './harness.mjs';
import { SCENES } from './scenes.mjs';
import { probe } from './record.mjs';
const clips = path.join(REPO_ROOT, 'video/public/clips'), out = path.join(REPO_ROOT, 'video/out'), tmp = path.join(out, 'sheet');
fs.mkdirSync(tmp, { recursive: true });
const tiles = [];
for (const s of SCENES) {
  const f = path.join(clips, s.name + '.mp4'); if (!fs.existsSync(f)) continue;
  const t = path.join(tmp, s.name + '.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(probe(f).dur / 2), '-i', f, '-frames:v', '1', '-vf',
    `scale=300:520:force_original_aspect_ratio=decrease,pad=300:540:(ow-iw)/2:0:black,drawtext=text='${s.name}':x=8:y=522:fontsize=16:fontcolor=white`, t]);
  tiles.push(t);
}
const cols = 6, rows = Math.ceil(tiles.length / cols);
const args = tiles.flatMap(t => ['-i', t]);
const layout = tiles.map((_, i) => `${(i % cols) * 300}_${Math.floor(i / cols) * 540}`).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args, '-filter_complex', `xstack=inputs=${tiles.length}:layout=${layout}:fill=black`, path.join(out, 'clips-sheet.png')]);
console.log('OK', path.join(out, 'clips-sheet.png'), tiles.length, 'kocka', cols + 'x' + rows);
