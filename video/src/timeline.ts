/**
 * Beat-synced timeline of the Showcase edit.
 *
 * The soundtrack is the same 15.4 s loop played twice (pass A, pass B) plus a
 * tail. Scene boundaries are beat indices into beats.json:
 *   pass A = beats 0..23, pass B = beats 24..47 (24 = the beat nearest loopAt),
 *   outro  = from tailStart (beat 48) to the end of the audio.
 *
 * Kept free of Remotion imports so it runs under `node --test`.
 */

export type BeatMap = {
  beats: number[];
  duration: number;
  loopAt: number;
  tailStart: number;
};

export type SceneId = 'intro' | 'calm-board' | 'fast-a' | 'casino-in' | 'stats' | 'fast-b' | 'outro';

export type SceneDef = { id: SceneId; fromBeat: number; toBeat: number };

export type SceneSlot = { id: SceneId; from: number; duration: number };

/** Frame of the i-th beat (Math.round). */
export const beatFrame = (i: number, beats: number[], fps = 30): number => Math.round(beats[i] * fps);

/** Index of the beat closest to time t (s). */
export const nearestBeat = (beats: number[], t: number): number => {
  let best = 0;
  for (let i = 1; i < beats.length; i++) if (Math.abs(beats[i] - t) < Math.abs(beats[best] - t)) best = i;
  return best;
};

const A = 0; // first beat of pass A
const B = 24; // first beat of pass B (nearest loopAt)
const TAIL = 48; // first beat of the tail (nearest tailStart)

export const SCENES: SceneDef[] = [
  { id: 'intro', fromBeat: A + 0, toBeat: A + 4 },
  { id: 'calm-board', fromBeat: A + 4, toBeat: A + 12 },
  { id: 'fast-a', fromBeat: A + 12, toBeat: B },
  { id: 'casino-in', fromBeat: B + 0, toBeat: B + 4 },
  { id: 'stats', fromBeat: B + 4, toBeat: B + 12 },
  { id: 'fast-b', fromBeat: B + 12, toBeat: TAIL },
  { id: 'outro', fromBeat: TAIL, toBeat: Number.POSITIVE_INFINITY },
];

/** Absolute start / duration (frames) of every scene; contiguous, covering [0, round(duration*fps)). */
export const layout = (map: BeatMap, fps = 30): SceneSlot[] => {
  const total = Math.round(map.duration * fps);
  const starts = SCENES.map((s) => {
    if (s.id === 'intro') return 0;
    if (s.id === 'outro') return Math.round(map.tailStart * fps);
    return beatFrame(s.fromBeat, map.beats, fps);
  });
  return SCENES.map((s, i) => {
    const end = i + 1 < SCENES.length ? starts[i + 1] : total;
    return { id: s.id, from: starts[i], duration: end - starts[i] };
  });
};

export const slotOf = (map: BeatMap, id: SceneId, fps = 30): SceneSlot => {
  const s = layout(map, fps).find((x) => x.id === id);
  if (!s) throw new Error(`unknown scene ${id}`);
  return s;
};

/**
 * Beat frames of a scene relative to its start: index k = beat (fromBeat + k).
 * Runs through toBeat inclusive (the last entry is the next scene's start).
 */
export const sceneBeats = (map: BeatMap, id: SceneId, fps = 30): number[] => {
  const def = SCENES.find((s) => s.id === id)!;
  const slot = slotOf(map, id, fps);
  const last = Math.min(def.toBeat, map.beats.length - 1);
  const out: number[] = [];
  for (let b = def.fromBeat; b <= last; b++) out.push(beatFrame(b, map.beats, fps) - slot.from);
  out[0] = 0;
  return out;
};
