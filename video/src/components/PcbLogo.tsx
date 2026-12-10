import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { getLength } from '@remotion/paths';
import { C, FONT, W, easeInOut, easeOutExpo } from '../theme';

export type PcbLogoProps = {
  delay?: number;
  /** Uniform scale around the wordmark centre (e.g. 0.6 for a small outro mark). */
  scale?: number;
  /** Vertical offset of the whole mark (px). */
  y?: number;
  /** Optional line under the wordmark (e.g. a URL). */
  subtitle?: string;
  /** Faint PCB-green glow behind the mark. */
  board?: boolean;
};

// Geometry in canvas px around the wordmark centre.
const CX = W / 2;
const CY = 900;
const PIN_TOP = CY - 150;
const PIN_BOTTOM = CY + 175;
const PIN_LEFT = CX - 365;
const PIN_RIGHT = CX + 365;

type Trace = { d: string; color: string; end: [number, number]; side: 'v' | 'h'; order: number };

/** Traces run from outside the frame inward and end at a pad next to the wordmark (45° bends only). */
const buildTraces = (): Trace[] => {
  const out: Trace[] = [];
  const xs = [315, 405, 495, 585, 675, 765];
  xs.forEach((px, i) => {
    // top
    const dx = px - CX;
    const sTop = dx * 1.35;
    const stubT = 70 + (i % 3) * 26;
    const yaT = PIN_TOP - stubT - Math.abs(sTop);
    out.push({
      d: `M ${px + sTop} -40 L ${px + sTop} ${yaT} L ${px} ${yaT + Math.abs(sTop)} L ${px} ${PIN_TOP}`,
      color: i % 3 === 1 ? C.signal : C.copper,
      end: [px, PIN_TOP],
      side: 'v',
      order: i,
    });
    // bottom (offset pins, different fan-out)
    const bx = px + 20;
    const dxb = bx - CX;
    const sBot = dxb * 1.1;
    const stubB = 60 + ((i + 1) % 3) * 30;
    const yaB = PIN_BOTTOM + stubB + Math.abs(sBot);
    out.push({
      d: `M ${bx + sBot} ${1960} L ${bx + sBot} ${yaB} L ${bx} ${yaB - Math.abs(sBot)} L ${bx} ${PIN_BOTTOM}`,
      color: i % 3 === 2 ? C.signal : C.copper,
      end: [bx, PIN_BOTTOM],
      side: 'v',
      order: i + 3,
    });
  });
  [CY - 50, CY + 10, CY + 70].forEach((py, i) => {
    const off = (i - 1) * 140;
    // left
    const xbL = PIN_LEFT - 50 - Math.abs(off);
    out.push({
      d: `M -40 ${py + off} L ${xbL} ${py + off} L ${xbL + Math.abs(off)} ${py} L ${PIN_LEFT} ${py}`,
      color: i === 1 ? C.signal : C.copper,
      end: [PIN_LEFT, py],
      side: 'h',
      order: 2 + i * 2,
    });
    // right
    const xbR = PIN_RIGHT + 50 + Math.abs(off);
    out.push({
      d: `M ${W + 40} ${py + off} L ${xbR} ${py + off} L ${xbR - Math.abs(off)} ${py} L ${PIN_RIGHT} ${py}`,
      color: i === 1 ? C.copper : C.signal,
      end: [PIN_RIGHT, py],
      side: 'h',
      order: 1 + i * 2,
    });
  });
  return out;
};

const WORD = 'Apex.';

export const PcbLogo: React.FC<PcbLogoProps> = ({ delay = 0, scale = 1, y = 0, subtitle, board = true }) => {
  const frame = useCurrentFrame();
  const t = frame - delay;
  const traces = useMemo(() => buildTraces().map((tr) => ({ ...tr, len: getLength(tr.d) })), []);

  const DRAW = 34; // frames per trace
  const ARRIVE = 44; // all traces have landed by here
  const wordStart = 36;

  // traces dim back once the wordmark has landed
  const dim = interpolate(t, [wordStart + 10, wordStart + 40], [1, 0.72], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const glow = interpolate(t, [ARRIVE - 8, ARRIVE + 6, ARRIVE + 40], [0, 1, 0.55], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const subIn = interpolate(t, [wordStart + 22, wordStart + 46], [0, 1], {
    easing: easeOutExpo,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ transform: `translateY(${y}px) scale(${scale})`, transformOrigin: `${CX}px ${CY}px` }}>
      {board && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 70% 42% at 50% ${(CY / 1920) * 100}%, ${C.pcb} 0%, rgba(10,52,39,0.35) 45%, rgba(7,9,11,0) 75%)`,
            opacity: interpolate(t, [0, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}
        />
      )}
      <svg width={W} height={1920} viewBox={`0 0 ${W} 1920`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <defs>
          <filter id="pcb-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <radialGradient id="pcb-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={C.signal} stopOpacity={0.22} />
            <stop offset="60%" stopColor={C.signal} stopOpacity={0.04} />
            <stop offset="100%" stopColor={C.signal} stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx={CX} cy={CY} rx={460} ry={260} fill="url(#pcb-core)" opacity={glow} />
        <g opacity={dim}>
          {traces.map((tr, i) => {
            const start = (tr.order * 5) % 12;
            const dur = ARRIVE - start;
            const p = interpolate(t, [start, start + Math.min(DRAW + 6, dur)], [0, 1], {
              easing: easeInOut,
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const landed = interpolate(t, [start + Math.min(DRAW + 6, dur) - 4, start + Math.min(DRAW + 6, dur) + 6], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const isSignal = tr.color === C.signal;
            const [ex, ey] = tr.end;
            const padW = tr.side === 'v' ? 16 : 26;
            const padH = tr.side === 'v' ? 26 : 16;
            return (
              <g key={i}>
                <path
                  d={tr.d}
                  fill="none"
                  stroke={tr.color}
                  strokeWidth={10}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={tr.len}
                  strokeDashoffset={tr.len * (1 - p)}
                  opacity={isSignal ? 0.7 : 0.4}
                  filter="url(#pcb-glow)"
                />
                <path
                  d={tr.d}
                  fill="none"
                  stroke={tr.color}
                  strokeWidth={isSignal ? 3.5 : 4}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={tr.len}
                  strokeDashoffset={tr.len * (1 - p)}
                />
                <rect
                  x={ex - padW / 2}
                  y={ey - padH / 2}
                  width={padW}
                  height={padH}
                  rx={4}
                  fill={tr.color}
                  opacity={landed}
                />
              </g>
            );
          })}
        </g>
      </svg>
      {/* wordmark */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          width: W,
          top: CY,
          transform: 'translateY(-50%)',
          textAlign: 'center',
          fontFamily: FONT,
          fontWeight: 800,
          fontSize: 230,
          lineHeight: 1,
          letterSpacing: '-0.05em',
          color: C.ink,
        }}
      >
        {WORD.split('').map((ch, i) => {
          const p = interpolate(t, [wordStart + i * 3, wordStart + i * 3 + 24], [0, 1], {
            easing: easeOutExpo,
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                opacity: p,
                filter: p < 1 ? `blur(${(1 - p) * 16}px)` : undefined,
                transform: `translateY(${(1 - p) * 22}px) scale(${0.96 + 0.04 * p})`,
                color: ch === '.' ? C.copper : undefined,
                textShadow: ch === '.' ? `0 0 ${30 * glow}px ${C.copper}88` : undefined,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
      {subtitle && (
        <div
          style={{
            position: 'absolute',
            left: CX - 420,
            width: 840,
            top: PIN_BOTTOM + 200,
            height: 200,
            borderRadius: '50%',
            background: C.bg,
            filter: 'blur(40px)',
            opacity: subIn * 0.92,
          }}
        />
      )}
      {subtitle && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            width: W,
            top: PIN_BOTTOM + 270,
            textAlign: 'center',
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: 48,
            letterSpacing: '-0.015em',
            color: C.mute,
            opacity: subIn,
            transform: `translateY(${(1 - subIn) * 16}px)`,
          }}
        >
          {subtitle}
        </div>
      )}
    </AbsoluteFill>
  );
};
