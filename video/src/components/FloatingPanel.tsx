import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { SPRING_UI, easeInOut, resolveSrc } from '../theme';

export type Crop = { x: number; y: number; w: number; h: number };

export type FloatingPanelProps = {
  /** Clip path relative to public/ (e.g. 'clips/board.mp4') or an absolute URL. */
  src: string;
  /** Region of the source video to show, in source pixels. Default: whole frame. */
  crop?: Crop;
  /** Ken Burns zoom at the start / end of the sequence. */
  zoomFrom?: number;
  zoomTo?: number;
  /** Corner radius in px. */
  radius?: number;
  /** Panel width on the canvas (default 960). Height follows the crop aspect. */
  width?: number;
  /** Source video dimensions (desktop clips are 2880×1800). */
  srcWidth?: number;
  srcHeight?: number;
  startFrom?: number;
  delay?: number;
  /** Ken Burns duration in frames (default: the whole sequence). */
  durationInFrames?: number;
  /** Offset of the panel centre from the canvas centre (px). */
  x?: number;
  y?: number;
  playbackRate?: number;
  /** When false the panel is already at rest on frame 0 (no spring entry) – for hard cuts. */
  entry?: boolean;
};

export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  src,
  srcWidth = 2880,
  srcHeight = 1800,
  crop,
  zoomFrom = 1,
  zoomTo = 1.15,
  radius = 36,
  width = 960,
  startFrom = 0,
  delay = 0,
  durationInFrames,
  x = 0,
  y = 0,
  playbackRate = 1,
  entry = true,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames: seqDur } = useVideoConfig();
  const t = frame - delay;
  const c = crop ?? { x: 0, y: 0, w: srcWidth, h: srcHeight };
  const height = (width * c.h) / c.w;
  const k = width / c.w; // source px → canvas px

  const p = entry ? spring({ frame: t, fps, config: SPRING_UI, durationInFrames: 34 }) : 1;
  const kbDur = Math.max(1, durationInFrames ?? seqDur - delay);
  const zoom = interpolate(t, [0, kbDur], [zoomFrom, zoomTo], {
    easing: easeInOut,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const opacity = interpolate(p, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' });
  const ty = (1 - p) * 140;
  const s = interpolate(p, [0, 1], [0.94, 1]);
  const blur = (1 - p) * 10;

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{
          position: 'relative',
          width,
          height,
          opacity,
          filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
          transform: `translate(${x}px, ${y + ty}px) scale(${s})`,
        }}
      >
        {/* soft, layered shadow */}
        <div
          style={{
            position: 'absolute',
            inset: '6% 5% -4%',
            borderRadius: radius,
            background: 'rgba(0,0,0,0.9)',
            filter: 'blur(70px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: radius,
            overflow: 'hidden',
            background: '#000',
            boxShadow: '0 30px 80px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.4)',
            transform: 'translateZ(0)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: `scale(${zoom})`,
              transformOrigin: '50% 50%',
            }}
          >
            <OffthreadVideo
              src={resolveSrc(src)}
              trimBefore={startFrom > 0 ? startFrom : undefined}
              playbackRate={playbackRate}
              muted
              style={{
                position: 'absolute',
                left: -c.x * k,
                top: -c.y * k,
                width: srcWidth * k,
                height: srcHeight * k,
                maxWidth: 'none',
              }}
            />
          </div>
          {/* hairline edge */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: radius,
              boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.10)',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
