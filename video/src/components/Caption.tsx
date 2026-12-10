import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { C, FONT, H, SAFE, TEXT_COL, easeOutExpo } from '../theme';

export type CaptionProps = {
  text: string;
  at?: 'top' | 'center' | 'bottom';
  /** Font size in px; never below 64. */
  size?: number;
  delay?: number;
  /** Frames between consecutive words (default 4). */
  stagger?: number;
  color?: string;
  /** Optional colour for the last word (e.g. C.copper). */
  accent?: string;
  weight?: 600 | 800;
  /** Frames the per-word entry takes. */
  wordDuration?: number;
};

const MIN_SIZE = 64;

export const Caption: React.FC<CaptionProps> = ({
  text,
  at = 'center',
  size = 104,
  delay = 0,
  stagger = 4,
  color = C.ink,
  accent,
  weight = 800,
  wordDuration = 22,
}) => {
  const frame = useCurrentFrame();
  const fontSize = Math.max(MIN_SIZE, size);
  const words = text.split(/\s+/).filter(Boolean);

  const vertical: React.CSSProperties =
    at === 'top'
      ? { top: SAFE.top + 40 }
      : at === 'bottom'
        ? { bottom: H - SAFE.bottom + 40 }
        : { top: SAFE.top, bottom: H - SAFE.bottom, display: 'flex', alignItems: 'center' };

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: TEXT_COL.left,
          width: TEXT_COL.width,
          ...vertical,
        }}
      >
        <div
          style={{
            width: '100%',
            textAlign: 'center',
            fontFamily: FONT,
            fontWeight: weight,
            fontSize,
            lineHeight: 1.08,
            letterSpacing: '-0.035em',
            color,
            fontFeatureSettings: '"kern", "liga", "ss01"',
            textWrap: 'balance',
          } as React.CSSProperties}
        >
          {words.map((w, i) => {
            const t = frame - delay - i * stagger;
            const p = interpolate(t, [0, wordDuration], [0, 1], {
              easing: easeOutExpo,
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const blur = (1 - p) * 12;
            return (
              <React.Fragment key={i}>
                <span
                  style={{
                    display: 'inline-block',
                    // room for Ő / Ű double acutes
                    paddingTop: fontSize * 0.08,
                    opacity: interpolate(p, [0, 0.6], [0, 1], { extrapolateRight: 'clamp' }),
                    filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
                    transform: `translateY(${(1 - p) * 24}px)`,
                    color: accent && i === words.length - 1 ? accent : undefined,
                  }}
                >
                  {w}
                </span>
                {i < words.length - 1 ? ' ' : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
