import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { getLength, getPointAtLength } from '@remotion/paths';
import { C, easeOutExpo } from '../theme';

export type LineChartProps = {
  points: number[];
  color?: string;
  width?: number;
  height?: number;
  delay?: number;
  /** Frames for the line to draw. */
  drawFrames?: number;
  /** Offset of the chart centre from the canvas centre (px). */
  x?: number;
  y?: number;
  /** When false, renders inline (no full-frame centring). */
  fill?: boolean;
  showGrid?: boolean;
};

/** Monotone cubic (Fritsch–Carlson) – smooth, never overshoots the data. */
const monotonePath = (pts: [number, number][]) => {
  const n = pts.length;
  if (n < 2) return '';
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t.push(0);
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      t.push((w1 + w2) / (w1 / m[i - 1] + w2 / m[i]));
    }
  }
  t.push(m[n - 2]);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C ${pts[i][0] + h} ${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h} ${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]} ${pts[i + 1][1]}`;
  }
  return d;
};

export const LineChart: React.FC<LineChartProps> = ({
  points,
  color = C.signal,
  width = 820,
  height = 560,
  delay = 0,
  drawFrames = 48,
  x = 0,
  y = 0,
  fill = true,
  showGrid = true,
}) => {
  const frame = useCurrentFrame();
  const pad = 24;
  const id = `lc${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const { d, len, pts } = useMemo(() => {
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    const p: [number, number][] = points.map((v, i) => [
      pad + (i / Math.max(1, points.length - 1)) * (width - 2 * pad),
      pad + (1 - (v - min) / span) * (height - 2 * pad),
    ]);
    const path = monotonePath(p);
    return { d: path, len: getLength(path), pts: p };
  }, [points, width, height]);

  const p = interpolate(frame - delay, [0, drawFrames], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const head = getPointAtLength(d, Math.max(0.001, len * p)) ?? { x: pts[0][0], y: pts[0][1] };
  const appear = interpolate(frame - delay, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const areaD = `${d} L ${pts[pts.length - 1][0]} ${height} L ${pts[0][0]} ${height} Z`;

  const svg = (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ overflow: 'visible', transform: `translate(${x}px, ${y}px)`, opacity: appear }}
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.32} />
          <stop offset="70%" stopColor={color} stopOpacity={0.06} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <rect x={0} y={-50} width={head.x} height={height + 100} />
        </clipPath>
        <filter id={`${id}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      {showGrid &&
        [0, 1, 2, 3].map((i) => {
          const gy = pad + (i / 3) * (height - 2 * pad);
          return (
            <line
              key={i}
              x1={0}
              x2={width}
              y1={gy}
              y2={gy}
              stroke="rgba(255,255,255,0.07)"
              strokeWidth={1.5}
              strokeDasharray={i === 3 ? undefined : '2 10'}
            />
          );
        })}
      <path d={areaD} fill={`url(#${id}-fill)`} clipPath={`url(#${id}-clip)`} />
      {/* glow pass */}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - p)}
        opacity={0.45}
        filter={`url(#${id}-glow)`}
      />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - p)}
      />
      <circle cx={head.x} cy={head.y} r={22} fill={color} opacity={0.22} filter={`url(#${id}-glow)`} />
      <circle cx={head.x} cy={head.y} r={11} fill={color} />
      <circle cx={head.x} cy={head.y} r={4.5} fill={C.bg} />
    </svg>
  );

  return fill ? (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>{svg}</AbsoluteFill>
  ) : (
    svg
  );
};
