import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { C, FONT, TEXT_COL, easeOutExpo } from '../theme';

/** Hungarian grouping with a thin no-break space: 48250 → "48 250". */
export const formatNumber = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');

/** 0 → `to` along easeOutExpo over `durationInFrames`, starting at `delay`. */
export const useCount = (to: number, durationInFrames: number, delay = 0) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, Math.max(1, durationInFrames)], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return { value: to * p, progress: p };
};

export type CounterProps = {
  to: number;
  label: string;
  durationInFrames: number;
  delay?: number;
  /** Number size in px (default 260). */
  size?: number;
  color?: string;
  suffix?: string;
  /** When false, renders inline (no full-frame centring). */
  fill?: boolean;
};

export const Counter: React.FC<CounterProps> = ({
  to,
  label,
  durationInFrames,
  delay = 0,
  size = 260,
  color = C.ink,
  suffix = '',
  fill = true,
}) => {
  const frame = useCurrentFrame();
  const { value } = useCount(to, durationInFrames, delay);
  const enter = interpolate(frame - delay, [0, 18], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const labelIn = interpolate(frame - delay - 6, [0, 20], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Fit the number inside the SAFE text column (820 px).
  const text = formatNumber(to) + suffix;
  const digits = text.replace(/\u202F/g, '').length;
  const spaces = text.length - digits;
  const fitSize = Math.min(size, Math.floor(TEXT_COL.width / (digits * 0.65 + spaces * 0.2)));

  const body = (
    <div style={{ textAlign: 'center', fontFamily: FONT }}>
      <div
        style={{
          fontWeight: 800,
          fontSize: fitSize,
          lineHeight: 1,
          letterSpacing: '-0.045em',
          fontVariantNumeric: 'tabular-nums',
          color,
          opacity: enter,
          transform: `translateY(${(1 - enter) * 30}px)`,
          filter: enter < 1 ? `blur(${(1 - enter) * 10}px)` : undefined,
        }}
      >
        {formatNumber(value)}
        {suffix}
      </div>
      <div
        style={{
          marginTop: fitSize * 0.12,
          fontWeight: 600,
          fontSize: Math.max(44, fitSize * 0.18),
          letterSpacing: '-0.02em',
          color: C.mute,
          opacity: labelIn,
          transform: `translateY(${(1 - labelIn) * 16}px)`,
        }}
      >
        {label}
      </div>
    </div>
  );

  return fill ? (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>{body}</AbsoluteFill>
  ) : (
    body
  );
};
