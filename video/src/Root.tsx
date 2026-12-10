import './fonts';
import React from 'react';
import { AbsoluteFill, Composition } from 'remotion';
import { C, FPS, H, W } from './theme';
import {
  Backdrop,
  Caption,
  Counter,
  FloatingPanel,
  LineChart,
  PcbLogo,
  PhoneFrame,
  SafeOverlay,
  StatWall,
} from './components';
import { SHOWCASE_FRAMES, Showcase } from './Showcase';

type PreviewProps = { showSafe: boolean };

const Stage: React.FC<{ showSafe: boolean; children: React.ReactNode }> = ({ showSafe, children }) => (
  <AbsoluteFill style={{ backgroundColor: C.bg }}>
    <Backdrop />
    {children}
    <SafeOverlay show={showSafe} />
  </AbsoluteFill>
);

const previews: { id: string; frames: number; showSafe: boolean; render: () => React.ReactNode }[] = [
  { id: 'PhoneFrame', frames: 90, showSafe: false, render: () => <PhoneFrame src="clips/chat.mp4" tilt={-6} /> },
  {
    id: 'FloatingPanel',
    frames: 120,
    showSafe: false,
    render: () => <FloatingPanel src="clips/board.mp4" crop={{ x: 940, y: 520, w: 1400, h: 1300 }} />,
  },
  { id: 'Caption', frames: 60, showSafe: true, render: () => <Caption text="Őrült gyűrű" at="center" size={128} /> },
  { id: 'Counter', frames: 75, showSafe: false, render: () => <Counter to={48250} label="Apex-érme" durationInFrames={45} /> },
  {
    id: 'StatWall',
    frames: 150,
    showSafe: false,
    render: () => (
      <StatWall
        items={[
          { value: 6, label: 'csatorna' },
          { value: 30, label: 'troll-effekt' },
          { value: 6, label: 'játék' },
          { value: 100, label: 'szint' },
          { value: 24, label: 'achievement' },
          { value: 12, label: 'titok' },
        ]}
      />
    ),
  },
  {
    id: 'LineChart',
    frames: 75,
    showSafe: false,
    render: () => <LineChart points={[12, 18, 15, 26, 22, 34, 31, 45, 52, 49, 63, 78]} color={C.signal} />,
  },
  { id: 'PcbLogo', frames: 120, showSafe: false, render: () => <PcbLogo subtitle="apex.richardatkari.hu" /> },
  { id: 'SafeOverlay', frames: 30, showSafe: true, render: () => null },
];

// Built once at module level so component identity stays stable.
const previewComps = previews.map((p) => {
  const Comp: React.FC<PreviewProps> = ({ showSafe }) => <Stage showSafe={showSafe}>{p.render()}</Stage>;
  Comp.displayName = `Preview${p.id}`;
  return { ...p, Comp };
});

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Showcase" component={Showcase} durationInFrames={SHOWCASE_FRAMES} fps={FPS} width={W} height={H} />
    {previewComps.map((p) => {
      const Comp = p.Comp;
      return (
        <Composition
          key={p.id}
          id={`Preview-${p.id}`}
          component={Comp}
          durationInFrames={p.frames}
          fps={FPS}
          width={W}
          height={H}
          defaultProps={{ showSafe: p.showSafe }}
        />
      );
    })}
  </>
);
