import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES, beatFrame, layout, nearestBeat, sceneBeats } from './timeline.ts';

const map = JSON.parse(readFileSync(new URL('./beats.json', import.meta.url), 'utf8'));
const FPS = 30;

test('beatFrame rounds beat time to the nearest frame', () => {
  assert.equal(beatFrame(0, [0.5], 30), 15);
  assert.equal(beatFrame(1, [0.5, 1.01], 30), 30);
  assert.equal(beatFrame(0, [0.5]), 15);
});

test('SCENES order', () => {
  assert.deepEqual(
    SCENES.map((s) => s.id),
    ['intro', 'calm-board', 'fast-a', 'casino-in', 'stats', 'fast-b', 'outro'],
  );
});

test('B pass starts at the beat nearest loopAt, outro at the beat nearest tailStart', () => {
  const b = SCENES.find((s) => s.id === 'casino-in')!;
  assert.equal(b.fromBeat, nearestBeat(map.beats, map.loopAt));
  const o = SCENES.find((s) => s.id === 'outro')!;
  assert.equal(o.fromBeat, nearestBeat(map.beats, map.tailStart));
});

test('layout covers [0, round(duration*fps)) without gaps or overlaps', () => {
  const l = layout(map);
  const total = Math.round(map.duration * FPS);
  assert.equal(l.length, SCENES.length);
  assert.equal(l[0].from, 0);
  for (let i = 1; i < l.length; i++) {
    assert.equal(l[i].from, l[i - 1].from + l[i - 1].duration, `gap/overlap before ${l[i].id}`);
  }
  const last = l[l.length - 1];
  assert.equal(last.from + last.duration, total);
  for (const s of l) assert.ok(s.duration > 0, `${s.id} has positive duration`);
});

test('every scene starts on a beat (intro at 0, outro at round(tailStart*fps))', () => {
  const l = layout(map);
  const beatFrames = map.beats.map((_: number, i: number) => beatFrame(i, map.beats, FPS));
  for (const s of l) {
    if (s.id === 'intro') assert.equal(s.from, 0);
    else if (s.id === 'outro') assert.equal(s.from, Math.round(map.tailStart * FPS));
    else assert.ok(beatFrames.includes(s.from), `${s.id} from=${s.from} is on a beat`);
  }
});

test('layout ids follow SCENES', () => {
  assert.deepEqual(layout(map).map((s) => s.id), SCENES.map((s) => s.id));
});

test('sceneBeats gives beat frames relative to the scene start', () => {
  const l = layout(map);
  const fa = l.find((s) => s.id === 'fast-a')!;
  const rel = sceneBeats(map, 'fast-a');
  assert.equal(rel.length, 13); // beats 12..24 inclusive of the end beat
  assert.equal(rel[0], 0);
  assert.equal(rel[12], fa.duration);
});
