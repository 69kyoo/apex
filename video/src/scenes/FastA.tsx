import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Backdrop, Caption, LineChart } from '../components';
import { C } from '../theme';
import { Cut, PanelShot, PhoneShot, SceneProps } from './common';

/** Activity per hour, redrawn label-free from the admin dashboard – a quiet night, then the shift picks up. */
const ACTIVITY = [3, 4, 3, 5, 4, 6, 5, 8, 7, 11, 10, 15, 14, 19, 18, 26, 24, 33, 38, 47];

/**
 * Beats 12–24 – hard cut on every beat:
 * chat ×2 · chat-part · mvr · mvr→#műszakátadás · profile · cosmetics ·
 * troll (director call) · troll (upside down) · admin + activity chart ×3.
 */
export const FastA: React.FC<SceneProps> = ({ b }) => {
  const d = (k: number, n = 1) => b[k + n] - b[k];
  return (
    <AbsoluteFill style={{ backgroundColor: C.bg }}>
      <Backdrop tint="rgba(91,240,224,0.05)" />

      <Cut from={b[0]} dur={d(0, 2)} name="chat">
        <PhoneShot
          src="clips/chat.mp4"
          at={4.9}
          dur={d(0, 2)}
          from={{ s: 0.86, y: 300, tilt: -10, r: -1.5 }}
          to={{ s: 0.8, y: 275, tilt: -5, r: 0 }}
        />
      </Cut>
      <Cut from={b[2]} dur={d(2)} name="chat-part">
        <PanelShot
          src="clips/chat-part.mp4"
          at={1.9}
          crop={{ x: 40, y: 240, w: 2140, h: 1560 }}
          width={1000}
          dur={d(2)}
          from={{ s: 1.08, y: 150, x: 30 }}
          to={{ s: 1.02, y: 140, x: 0 }}
          zoomFrom={1.02}
          zoomTo={1.1}
          radius={28}
        />
      </Cut>
      <Cut from={b[0]} dur={d(0, 3)} name="caption">
        <Caption text="Egy csapat. Egy chat." at="top" size={100} delay={2} />
      </Cut>

      <Cut from={b[3]} dur={d(3)} name="mvr-checks">
        <PhoneShot
          src="clips/mvr.mp4"
          at={2.3}
          dur={d(3)}
          from={{ s: 1.42, y: -120, r: 2.5 }}
          to={{ s: 1.32, y: -110, r: 1.5 }}
        />
      </Cut>
      <Cut from={b[4]} dur={d(4)} name="mvr-handover">
        <PhoneShot
          src="clips/mvr.mp4"
          at={8.55}
          dur={d(4)}
          from={{ s: 0.92, x: 70, tilt: 14 }}
          to={{ s: 0.96, x: 20, tilt: 8 }}
        />
      </Cut>
      <Cut from={b[5]} dur={d(5)} name="profile-card">
        <PhoneShot
          src="clips/profile.mp4"
          at={1.85}
          dur={d(5)}
          from={{ s: 1.5, y: 560, r: -2.5 }}
          to={{ s: 1.4, y: 520, r: -1.5 }}
        />
      </Cut>
      <Cut from={b[6]} dur={d(6)} name="profile-cosmetics">
        <PhoneShot
          src="clips/profile.mp4"
          at={4.75}
          dur={d(6)}
          from={{ s: 0.9, x: -70, tilt: -14 }}
          to={{ s: 0.95, x: -20, tilt: -8 }}
        />
      </Cut>
      <Cut from={b[7]} dur={d(7)} name="troll-call">
        <PhoneShot src="clips/troll.mp4" at={1.95} dur={d(7)} from={{ s: 1.12, y: 40 }} to={{ s: 1.04, y: 20 }} />
      </Cut>
      <Cut from={b[8]} dur={d(8)} name="troll-flip">
        <PhoneShot
          src="clips/troll.mp4"
          at={8.05}
          dur={d(8)}
          from={{ s: 0.94, r: 4 }}
          to={{ s: 0.98, r: 0 }}
        />
      </Cut>

      <Cut from={b[9]} name="admin">
        <PanelShot
          src="clips/admin.mp4"
          at={1.8}
          crop={{ x: 500, y: 200, w: 2340, h: 780 }}
          width={1000}
          dur={d(9, 3)}
          from={{ s: 1.06, y: -420 }}
          to={{ s: 1.0, y: -400 }}
          zoomFrom={1}
          zoomTo={1.06}
          radius={26}
        />
        <LineChart points={ACTIVITY} color={C.signal} width={860} height={560} y={250} delay={4} drawFrames={44} />
      </Cut>
    </AbsoluteFill>
  );
};
