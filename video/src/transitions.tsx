import React from 'react';
import { AbsoluteFill, Easing, interpolate } from 'remotion';
import { linearTiming } from '@remotion/transitions';
import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions';
import { C, H, W } from './theme';

type NoProps = Record<string, never>;

/** Fast-out timing: the incoming scene is mostly in within a few frames of the beat. */
export const snapTiming = (frames: number) =>
  linearTiming({ durationInFrames: frames, easing: Easing.bezier(0.16, 1, 0.3, 1) });
/** Gentler in-out timing for the calm transitions. */
export const smoothTiming = (frames: number) =>
  linearTiming({ durationInFrames: frames, easing: Easing.bezier(0.45, 0, 0.25, 1) });

/* ---------- blur-fade: incoming sharpens out of a blur, outgoing softens ---------- */

const BlurFadeComp: React.FC<TransitionPresentationComponentProps<NoProps>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
}) => {
  const entering = presentationDirection === 'entering';
  const style: React.CSSProperties = entering
    ? {
        opacity: interpolate(p, [0, 0.7], [0, 1], { extrapolateRight: 'clamp' }),
        filter: p < 1 ? `blur(${(1 - p) * 24}px)` : undefined,
        transform: `scale(${1.04 - 0.04 * p})`,
      }
    : {
        filter: p > 0 ? `blur(${p * 18}px)` : undefined,
        transform: `scale(${1 + 0.03 * p})`,
      };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

export const blurFade = (): TransitionPresentation<NoProps> => ({ component: BlurFadeComp, props: {} });

/* ---------- scale-through: outgoing flies past the camera, incoming settles ---------- */

const ScaleThroughComp: React.FC<TransitionPresentationComponentProps<NoProps>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
}) => {
  const entering = presentationDirection === 'entering';
  const style: React.CSSProperties = entering
    ? {
        opacity: interpolate(p, [0.15, 0.75], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        transform: `scale(${0.86 + 0.14 * p})`,
        filter: p < 1 ? `blur(${(1 - p) * 10}px)` : undefined,
      }
    : {
        opacity: interpolate(p, [0, 0.8], [1, 0], { extrapolateRight: 'clamp' }),
        transform: `scale(${1 + 0.6 * p})`,
        filter: p > 0 ? `blur(${p * 14}px)` : undefined,
      };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

export const scaleThrough = (): TransitionPresentation<NoProps> => ({ component: ScaleThroughComp, props: {} });

/* ---------- neon iris: circular mask opens from the centre with a glowing rim ---------- */

type IrisProps = { color: string };
const MAX_R = Math.ceil(Math.hypot(W / 2, H / 2)) + 40;

const IrisComp: React.FC<TransitionPresentationComponentProps<IrisProps>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
  passedProps,
}) => {
  if (presentationDirection === 'exiting') {
    return (
      <AbsoluteFill style={{ transform: `scale(${1 + 0.08 * p})`, filter: `brightness(${1 - 0.6 * p})` }}>
        {children}
      </AbsoluteFill>
    );
  }
  const r = Math.max(0, p * MAX_R);
  const rim = interpolate(p, [0, 0.15, 1], [0, 1, 0], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `circle(${r}px at 50% 50%)` }}>{children}</AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: W / 2 - r,
          top: H / 2 - r,
          width: 2 * r,
          height: 2 * r,
          borderRadius: '50%',
          boxShadow: `0 0 0 3px ${passedProps.color}, 0 0 40px 8px ${passedProps.color}, inset 0 0 60px ${passedProps.color}`,
          opacity: rim,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

export const neonIris = (color: string = C.neon): TransitionPresentation<IrisProps> => ({
  component: IrisComp,
  props: { color },
});
