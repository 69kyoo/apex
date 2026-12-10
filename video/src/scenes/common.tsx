import React from 'react';
import { AbsoluteFill, Freeze, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { FPS, easeOutExpo } from '../theme';
import { FloatingPanel, PhoneFrame } from '../components';
import type { Crop } from '../components';

/** Scene props: beat frames relative to the scene start (index k = k-th beat of the scene). */
export type SceneProps = { b: number[] };

/** Seconds of source clip → frames (for trimBefore). */
export const sec = (s: number) => Math.round(s * FPS);

/** Camera pose of a shot: scale, offset (px), in-plane rotation (deg), 3D yaw of the phone (deg). */
export type Pose = { s?: number; x?: number; y?: number; r?: number; tilt?: number };

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * Motion curve for a beat shot: a quick expo "punch" that settles within ~10 frames
 * plus a slow linear drift for the rest of the shot, so nothing ever stops dead.
 */
export const usePose = (from: Pose, to: Pose, dur: number) => {
  const t = useCurrentFrame();
  const snap = interpolate(t, [0, 12], [0, 1], { easing: easeOutExpo, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const drift = interpolate(t, [0, Math.max(1, dur)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'extend' });
  const p = 0.55 * snap + 0.45 * drift;
  return {
    s: lerp(from.s ?? 1, to.s ?? from.s ?? 1, p),
    x: lerp(from.x ?? 0, to.x ?? from.x ?? 0, p),
    y: lerp(from.y ?? 0, to.y ?? from.y ?? 0, p),
    r: lerp(from.r ?? 0, to.r ?? from.r ?? 0, p),
    tilt: lerp(from.tilt ?? 0, to.tilt ?? from.tilt ?? 0, p),
  };
};

/** Hard cut: content lives in [from, from+dur). dur omitted → runs to the end of the scene. */
export const Cut: React.FC<{ from: number; dur?: number; children: React.ReactNode; name?: string }> = ({
  from,
  dur,
  children,
  name,
}) => (
  <Sequence from={from} durationInFrames={dur} name={name} layout="absolute-fill">
    {children}
  </Sequence>
);

export type PhoneShotProps = {
  src: string;
  /** Source time (s) the shot starts at. */
  at: number;
  from: Pose;
  to?: Pose;
  dur: number;
  /** Spring entry of the phone (only for a phone appearing out of nothing). */
  entry?: boolean;
};

/** A phone-frame shot with beat-shot camera motion. Mount inside a <Cut>. */
export const PhoneShot: React.FC<PhoneShotProps> = ({ src, at, from, to, dur, entry = false }) => {
  const p = usePose(from, to ?? from, dur);
  return (
    <AbsoluteFill style={{ transform: `translate(${p.x}px, ${p.y}px) rotate(${p.r}deg) scale(${p.s})` }}>
      <PhoneFrame src={src} startFrom={sec(at)} tilt={p.tilt} entry={entry} float={false} />
    </AbsoluteFill>
  );
};

export type PanelShotProps = {
  src: string;
  at: number;
  crop: Crop;
  width?: number;
  from: Pose;
  to?: Pose;
  dur: number;
  zoomFrom?: number;
  zoomTo?: number;
  radius?: number;
};

/** A desktop floating-panel shot with beat-shot camera motion. Mount inside a <Cut>. */
export const PanelShot: React.FC<PanelShotProps> = ({
  src,
  at,
  crop,
  width = 960,
  from,
  to,
  dur,
  zoomFrom = 1,
  zoomTo = 1.08,
  radius = 32,
}) => {
  const p = usePose(from, to ?? from, dur);
  return (
    <AbsoluteFill
      style={{
        transform: `translate(${p.x}px, ${p.y}px) perspective(3000px) rotateY(${p.tilt}deg) rotate(${p.r}deg) scale(${p.s})`,
      }}
    >
      <FloatingPanel
        src={src}
        startFrom={sec(at)}
        crop={crop}
        width={width}
        entry={false}
        zoomFrom={zoomFrom}
        zoomTo={zoomTo}
        durationInFrames={dur}
        radius={radius}
      />
    </AbsoluteFill>
  );
};

/** Plays children at `speed`× starting from child frame `offset` (time remap via <Freeze>). */
export const TimeScale: React.FC<{ speed: number; offset?: number; children: React.ReactNode }> = ({
  speed,
  offset = 0,
  children,
}) => {
  const f = useCurrentFrame();
  return <Freeze frame={Math.max(0, f * speed + offset)}>{children}</Freeze>;
};
