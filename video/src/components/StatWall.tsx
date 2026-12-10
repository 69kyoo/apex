import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { BEAT_FRAMES, C, FONT, SAFE, TEXT_COL, easeOutExpo } from '../theme';
import { formatNumber, useCount } from './Counter';

export type StatItem = { value: number; label: string };

export type StatWallProps = {
  items: StatItem[];
  /** Frames between consecutive items (default: one beat at 104 BPM). */
  beatFrames?: number;
  delay?: number;
  /** Frames each number takes to count up. */
  countFrames?: number;
  /** Colour of the numbers. */
  color?: string;
  /** Colour of the short rule above each number. */
  accent?: string;
};

const Cell: React.FC<{
  item: StatItem;
  start: number;
  countFrames: number;
  color: string;
  accent: string;
  size: number;
}> = ({ item, start, countFrames, color, accent, size }) => {
  const frame = useCurrentFrame();
  const { value } = useCount(item.value, countFrames, start);
  const p = interpolate(frame - start, [0, 20], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const rule = interpolate(frame - start, [0, 26], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        fontFamily: FONT,
        opacity: p,
        transform: `translateY(${(1 - p) * 28}px)`,
        filter: p < 1 ? `blur(${(1 - p) * 10}px)` : undefined,
        paddingLeft: 8,
      }}
    >
      <div
        style={{
          width: 56,
          height: 4,
          borderRadius: 2,
          background: accent,
          transform: `scaleX(${rule})`,
          transformOrigin: '0 50%',
          marginBottom: 26,
          boxShadow: `0 0 18px ${accent}88`,
        }}
      />
      <div
        style={{
          fontWeight: 800,
          fontSize: size,
          lineHeight: 0.95,
          letterSpacing: '-0.05em',
          fontVariantNumeric: 'tabular-nums',
          color,
        }}
      >
        {formatNumber(value)}
      </div>
      <div
        style={{
          marginTop: 14,
          fontWeight: 600,
          fontSize: 46,
          letterSpacing: '-0.02em',
          color: C.mute,
          whiteSpace: 'nowrap',
        }}
      >
        {item.label}
      </div>
    </div>
  );
};

export const StatWall: React.FC<StatWallProps> = ({
  items,
  beatFrames = BEAT_FRAMES,
  delay = 0,
  countFrames = 32,
  color = C.ink,
  accent = C.copper,
}) => {
  const cells = items.slice(0, 6);
  const maxDigits = Math.max(1, ...cells.map((c) => formatNumber(c.value).length));
  // Fit the widest number into a 400 px column.
  const size = Math.min(200, Math.floor(400 / (maxDigits * 0.62)));
  const bandH = SAFE.bottom - SAFE.top;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: TEXT_COL.left + 20,
          width: TEXT_COL.width - 20,
          top: SAFE.top,
          height: bandH,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gridTemplateRows: 'repeat(3, auto)',
          alignContent: 'center',
          rowGap: 96,
          columnGap: 40,
        }}
      >
        {cells.map((item, i) => (
          <Cell
            key={i}
            item={item}
            start={delay + Math.round(i * beatFrames)}
            countFrames={countFrames}
            color={color}
            accent={accent}
            size={size}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};
