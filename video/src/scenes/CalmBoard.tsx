import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Backdrop, Caption } from '../components';
import { C } from '../theme';
import { Cut, PanelShot, SceneProps } from './common';

/**
 * Beats 4–12 – the calm, airy part. The work-instruction drawing floats in a
 * desktop panel with slow push-ins: first the layer toggles, then (cut on the
 * downbeat, beat 8) the marker pen circling C951.
 */
export const CalmBoard: React.FC<SceneProps> = ({ b }) => (
  <AbsoluteFill style={{ backgroundColor: C.bg }}>
    <Backdrop tint="rgba(227,161,94,0.07)" />
    <Cut from={0} dur={b[4]} name="board-layers">
      <PanelShot
        src="clips/board.mp4"
        at={0}
        crop={{ x: 820, y: 520, w: 1720, h: 1300 }}
        width={1000}
        dur={b[4]}
        from={{ s: 1.0, y: 120 }}
        to={{ s: 1.04, y: 110 }}
        zoomFrom={1}
        zoomTo={1.1}
      />
    </Cut>
    <Cut from={b[4]} name="board-pen">
      <PanelShot
        src="clips/board.mp4"
        at={6.2}
        crop={{ x: 1080, y: 520, w: 1240, h: 1160 }}
        width={940}
        dur={b[8] - b[4] + 8}
        from={{ s: 0.97, y: 140 }}
        to={{ s: 1.01, y: 130 }}
        zoomFrom={1.02}
        zoomTo={1.16}
      />
    </Cut>
    <Caption text="Munkautasítás. Élőben." at="top" size={100} delay={6} accent={C.copper} />
  </AbsoluteFill>
);
