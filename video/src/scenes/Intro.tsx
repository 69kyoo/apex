import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Backdrop, Caption, PcbLogo } from '../components';
import { C } from '../theme';
import { Cut, PhoneShot, SceneProps, TimeScale } from './common';

/**
 * Beats 0–4. PCB traces snap into the "Apex." mark (played 1.75× so the
 * wordmark lands just before beat 2), hard cut on beat 2 to the login screen:
 * only a name is needed.
 */
export const Intro: React.FC<SceneProps> = ({ b }) => (
  <AbsoluteFill style={{ backgroundColor: C.bg }}>
    <Cut from={0} dur={b[2]} name="logo">
      <AbsoluteFill style={{ backgroundColor: C.bg }} />
      <TimeScale speed={1.75} offset={8}>
        <PcbLogo />
      </TimeScale>
    </Cut>
    <Cut from={b[2]} name="login">
      <Backdrop tint="rgba(91,240,224,0.06)" />
      <PhoneShot
        src="clips/login.mp4"
        at={2.55}
        dur={b[4] - b[2] + 10}
        from={{ s: 0.86, y: 300, tilt: -9, r: -1 }}
        to={{ s: 0.8, y: 270, tilt: -5, r: 0 }}
      />
      <Caption text="Csak egy név." at="top" size={104} delay={3} />
    </Cut>
  </AbsoluteFill>
);
