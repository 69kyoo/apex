import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Backdrop, StatWall } from '../components';
import { C } from '../theme';
import { SceneProps } from './common';

const ITEMS = [
  { value: 6, label: 'csatorna' },
  { value: 30, label: 'troll-effekt' },
  { value: 6, label: 'játék' },
  { value: 100, label: 'szint' },
  { value: 24, label: 'achievement' },
  { value: 12, label: 'titok' },
];

/** Beats 28–36 – airy stat wall, one number per beat, two beats to breathe. */
export const Stats: React.FC<SceneProps> = ({ b }) => (
  <AbsoluteFill style={{ backgroundColor: '#0a0612' }}>
    <Backdrop tint="rgba(168,85,247,0.12)" />
    <StatWall items={ITEMS} beatFrames={(b[6] - b[0]) / 6} delay={1} accent={C.neon} />
  </AbsoluteFill>
);
