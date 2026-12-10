import React from 'react';
import { AbsoluteFill, Audio, staticFile } from 'remotion';
import { TransitionSeries } from '@remotion/transitions';
import type { TransitionPresentation, TransitionTiming } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import beatMap from './beats.json';
import { C, FPS } from './theme';
import { SceneId, layout, sceneBeats } from './timeline';
import { blurFade, neonIris, scaleThrough, smoothTiming, snapTiming } from './transitions';
import { CalmBoard } from './scenes/CalmBoard';
import { CasinoIn } from './scenes/CasinoIn';
import { FastA } from './scenes/FastA';
import { FastB } from './scenes/FastB';
import { Intro } from './scenes/Intro';
import { Outro } from './scenes/Outro';
import { Stats } from './scenes/Stats';
import type { SceneProps } from './scenes/common';

const SCENE_COMPONENTS: Record<SceneId, React.FC<SceneProps>> = {
  intro: Intro,
  'calm-board': CalmBoard,
  'fast-a': FastA,
  'casino-in': CasinoIn,
  stats: Stats,
  'fast-b': FastB,
  outro: Outro,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPresentation = TransitionPresentation<any>;

/**
 * Transition *into* each scene. It starts exactly on the scene's beat: the
 * outgoing scene is lengthened by the transition, so every scene still starts
 * on its beat and the total length equals the audio.
 */
const INTO: Partial<Record<SceneId, { frames: number; presentation: AnyPresentation; timing: (n: number) => TransitionTiming }>> = {
  'calm-board': { frames: 12, presentation: blurFade(), timing: smoothTiming },
  'fast-a': { frames: 8, presentation: slide({ direction: 'from-right' }), timing: snapTiming },
  'casino-in': { frames: 10, presentation: neonIris(C.neon), timing: snapTiming },
  stats: { frames: 10, presentation: scaleThrough(), timing: snapTiming },
  'fast-b': { frames: 8, presentation: wipe({ direction: 'from-bottom' }), timing: snapTiming },
  outro: { frames: 12, presentation: blurFade(), timing: smoothTiming },
};

export const SHOWCASE_FRAMES = Math.round(beatMap.duration * FPS);

export const Showcase: React.FC = () => {
  const slots = layout(beatMap, FPS);
  const children: React.ReactNode[] = [];
  slots.forEach((slot, i) => {
    const next = slots[i + 1];
    const tr = next ? INTO[next.id] : undefined;
    const Scene = SCENE_COMPONENTS[slot.id];
    children.push(
      <TransitionSeries.Sequence key={slot.id} durationInFrames={slot.duration + (tr?.frames ?? 0)} name={slot.id}>
        <Scene b={sceneBeats(beatMap, slot.id, FPS)} />
      </TransitionSeries.Sequence>,
    );
    if (tr) {
      children.push(
        <TransitionSeries.Transition
          key={`${slot.id}->${next.id}`}
          presentation={tr.presentation}
          timing={tr.timing(tr.frames)}
        />,
      );
    }
  });
  return (
    <AbsoluteFill style={{ backgroundColor: C.bg }}>
      <TransitionSeries>{children}</TransitionSeries>
      <Audio src={staticFile('music.wav')} />
    </AbsoluteFill>
  );
};
