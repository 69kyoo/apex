import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { Backdrop, Caption } from '../components';
import { C } from '../theme';
import { Cut, PhoneShot, SceneProps } from './common';

/** Beats 24–28 – the neon colour shift: end-of-shift casino. */
export const CasinoIn: React.FC<SceneProps> = ({ b }) => {
  const f = useCurrentFrame();
  const glow = interpolate(f, [0, 10, 60], [0.55, 0.32, 0.22], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: '#0a0612' }}>
      <Backdrop tint={`rgba(168,85,247,${glow})`} />
      <Cut from={0} name="lobby">
        <PhoneShot
          src="clips/casino-lobby.mp4"
          at={1.4}
          dur={b[4]}
          from={{ s: 0.84, y: 300, tilt: 10 }}
          to={{ s: 0.8, y: 280, tilt: 4 }}
          entry
        />
      </Cut>
      <Caption text="Műszakvégi kaszinó." at="top" size={104} delay={4} accent={C.neon} />
    </AbsoluteFill>
  );
};
