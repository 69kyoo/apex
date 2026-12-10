import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Backdrop, Caption } from '../components';
import { C } from '../theme';
import { Cut, PanelShot, PhoneShot, Pose, SceneProps } from './common';

type Game = { src: string; at: number; from: Pose; to: Pose };

/** One game per beat; phones stay below the caption band but vary scale, yaw and roll. */
const GAMES: Game[] = [
  { src: 'clips/plinko.mp4', at: 1.0, from: { s: 0.84, y: 290, tilt: -12, r: -1.5 }, to: { s: 0.8, y: 270, tilt: -6, r: 0 } },
  { src: 'clips/wheel.mp4', at: 2.0, from: { s: 1.0, y: 450, r: 3 }, to: { s: 0.94, y: 420, r: 1 } },
  { src: 'clips/crash.mp4', at: 3.65, from: { s: 0.84, x: 60, y: 290, tilt: 12 }, to: { s: 0.8, x: 20, y: 270, tilt: 6 } },
  { src: 'clips/avia.mp4', at: 3.3, from: { s: 1.08, y: 560, r: -2.5 }, to: { s: 1.0, y: 520, r: -1 } },
  { src: 'clips/roulette.mp4', at: 2.4, from: { s: 0.84, x: -60, y: 290, tilt: -12, r: 1 }, to: { s: 0.8, x: -20, y: 270, tilt: -6, r: 0 } },
  { src: 'clips/blackjack.mp4', at: 4.15, from: { s: 0.98, y: 440 }, to: { s: 0.9, y: 400 } },
];

/**
 * Beats 36–48 – casino montage on every beat (Plinko, Káosz Kerék, Crash,
 * Jacht Pilóta, Rulett, Blackjack), then level-up, quests and the secrets list.
 */
export const FastB: React.FC<SceneProps> = ({ b }) => {
  const d = (k: number, n = 1) => b[k + n] - b[k];
  return (
    <AbsoluteFill style={{ backgroundColor: '#0a0612' }}>
      <Backdrop tint="rgba(168,85,247,0.14)" />
      {GAMES.map((g, k) => (
        <Cut key={g.src} from={b[k]} dur={d(k)} name={g.src}>
          <PhoneShot src={g.src} at={g.at} dur={d(k)} from={g.from} to={g.to} />
        </Cut>
      ))}
      <Cut from={b[0]} dur={b[6]} name="caption-coin">
        <Caption text="Virtuális coin." at="top" size={72} weight={600} color={C.mute} delay={3} />
      </Cut>

      <Cut from={b[6]} dur={d(6, 2)} name="levelup">
        <PhoneShot src="clips/levelup.mp4" at={0.15} dur={d(6, 2)} from={{ s: 1.0, y: 0 }} to={{ s: 1.12, y: 60 }} />
      </Cut>
      <Cut from={b[8]} dur={d(8)} name="quests">
        <PhoneShot
          src="clips/levelup.mp4"
          at={6.0}
          dur={d(8)}
          from={{ s: 0.95, x: 70, tilt: 14, r: 1 }}
          to={{ s: 0.98, x: 20, tilt: 8, r: 0 }}
        />
      </Cut>

      <Cut from={b[9]} name="secrets">
        <Backdrop tint="rgba(255,255,255,0.05)" />
        <PanelShot
          src="clips/secrets.mp4"
          at={0.5}
          crop={{ x: 930, y: 272, w: 1092, h: 1430 }}
          width={760}
          dur={d(9, 3)}
          from={{ s: 1.05, y: 170 }}
          to={{ s: 1.0, y: 150 }}
          zoomFrom={1}
          zoomTo={1.06}
          radius={30}
        />
        <Caption text="12 titok. Megtalálod?" at="top" size={104} delay={3} accent={C.copper} />
      </Cut>
    </AbsoluteFill>
  );
};
