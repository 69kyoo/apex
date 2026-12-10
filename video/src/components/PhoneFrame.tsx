import React from 'react';
import { AbsoluteFill, OffthreadVideo, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SPRING_UI, resolveSrc } from '../theme';

export type PhoneFrameProps = {
  /** Clip path relative to public/ (e.g. 'clips/chat.mp4') or an absolute URL. */
  src: string;
  /** Source frame the clip starts from. */
  startFrom?: number;
  /** Resting 3D yaw in degrees (positive turns the screen to the left). */
  tilt?: number;
  /** Extra uniform scale on top of the base size. */
  scale?: number;
  /** Frames to wait before the spring entry starts. */
  delay?: number;
  /** Offset of the phone centre from the canvas centre (px). */
  x?: number;
  y?: number;
  /** Phone body width in px (default 800). */
  width?: number;
  /** Gentle idle float after the entry (default true). */
  float?: boolean;
  playbackRate?: number;
  /** When false the phone is already at rest on frame 0 (no spring entry) – for hard cuts. */
  entry?: boolean;
};

// Mobile clips are 430×932 CSS px.
const SCREEN_ASPECT = 932 / 430;

export const PhoneFrame: React.FC<PhoneFrameProps> = ({
  src,
  startFrom = 0,
  tilt = 0,
  scale = 1,
  delay = 0,
  x = 0,
  y = 0,
  width = 800,
  float = true,
  playbackRate = 1,
  entry = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - delay;

  const p = entry ? spring({ frame: t, fps, config: SPRING_UI, durationInFrames: 36 }) : 1;
  const k = width / 800;
  const ring = 3 * k; // polished edge
  const bezel = 15 * k; // black glass border
  const outerR = 112 * k;
  const screenW = width - 2 * (ring + bezel);
  const screenH = screenW * SCREEN_ASPECT;
  const bodyH = screenH + 2 * (ring + bezel);
  const screenR = outerR - ring - bezel;

  const idle = float ? Math.sin(Math.max(0, t) / 38) * 6 : 0;
  const ty = (1 - p) * 320 + idle;
  const rotY = tilt + (1 - p) * -14;
  const rotX = (1 - p) * 10;
  const s = scale * interpolate(p, [0, 1], [0.92, 1]);
  const opacity = interpolate(p, [0, 0.35], [0, 1], { extrapolateRight: 'clamp' });

  const btn = (top: number, h: number, side: 'l' | 'r'): React.CSSProperties => ({
    position: 'absolute',
    top: top * k,
    [side === 'l' ? 'left' : 'right']: -2.5 * k,
    width: 3.5 * k,
    height: h * k,
    borderRadius: 2 * k,
    background: 'linear-gradient(90deg,#3a3d42,#1a1c1f 60%,#2b2e32)',
  });

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', perspective: 4200 }}>
      <div
        style={{
          position: 'relative',
          width,
          height: bodyH,
          opacity,
          transform: `translate3d(${x}px, ${y + ty}px, 0) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${s})`,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* soft contact shadow */}
        <div
          style={{
            position: 'absolute',
            top: 90 * k,
            left: 50 * k,
            right: 50 * k,
            bottom: -20 * k,
            borderRadius: outerR,
            background: 'rgba(0,0,0,0.85)',
            filter: `blur(${60 * k}px)`,
            transform: `translateY(${50 * k}px)`,
          }}
        />
        {/* side buttons */}
        <div style={btn(330, 70, 'l')} />
        <div style={btn(430, 120, 'l')} />
        <div style={btn(580, 120, 'l')} />
        <div style={btn(470, 190, 'r')} />
        {/* polished edge ring */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: outerR,
            background: 'linear-gradient(145deg,#7a7f87 0%,#2c2f34 22%,#16181b 50%,#33363b 78%,#6e737a 100%)',
            boxShadow: `0 0 0 ${1 * k}px rgba(255,255,255,0.10), 0 ${40 * k}px ${90 * k}px rgba(0,0,0,0.55), 0 ${12 * k}px ${30 * k}px rgba(0,0,0,0.45)`,
          }}
        />
        {/* glass body */}
        <div
          style={{
            position: 'absolute',
            inset: ring,
            borderRadius: outerR - ring,
            background: '#030405',
            boxShadow: `inset 0 0 0 ${1 * k}px rgba(255,255,255,0.06)`,
          }}
        />
        {/* screen */}
        <div
          style={{
            position: 'absolute',
            left: ring + bezel,
            top: ring + bezel,
            width: screenW,
            height: screenH,
            borderRadius: screenR,
            overflow: 'hidden',
            background: '#000',
            transform: 'translateZ(0)',
          }}
        >
          <OffthreadVideo
            src={resolveSrc(src)}
            trimBefore={startFrom > 0 ? startFrom : undefined}
            playbackRate={playbackRate}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          {/* faint glass reflection */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(118deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 28%, rgba(255,255,255,0) 42%)',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
