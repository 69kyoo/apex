import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { PcbLogo } from '../components';
import { C, FONT, W, easeOutExpo } from '../theme';
import { SceneProps } from './common';

const URL = 'apex.richardatkari.hu';

/** Tail of the music: a small PCB mark with "Apex." and the URL, held, then a soft fade. */
export const Outro: React.FC<SceneProps> = () => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const url = interpolate(f, [46, 70], [0, 1], { easing: easeOutExpo, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const out = interpolate(f, [durationInFrames - 14, durationInFrames - 1], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill style={{ backgroundColor: C.bg }}>
      <AbsoluteFill style={{ opacity: out }}>
        {/* the scaled-down traces would end mid-air: let them fade out towards the edges */}
        <AbsoluteFill
          style={{
            WebkitMaskImage: 'radial-gradient(ellipse 46% 30% at 50% 45%, #000 45%, transparent 100%)',
            maskImage: 'radial-gradient(ellipse 46% 30% at 50% 45%, #000 45%, transparent 100%)',
          }}
        >
          <PcbLogo scale={0.62} y={-40} delay={0} />
        </AbsoluteFill>
        <div
          style={{
            position: 'absolute',
            left: 0,
            width: W,
            top: 1150,
            textAlign: 'center',
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: 46,
            letterSpacing: '-0.01em',
            color: C.mute,
            opacity: url,
            transform: `translateY(${(1 - url) * 18}px)`,
            filter: url < 1 ? `blur(${(1 - url) * 8}px)` : undefined,
          }}
        >
          {URL}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
