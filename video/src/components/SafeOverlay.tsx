import React from 'react';
import { AbsoluteFill } from 'remotion';
import { FONT, H, SAFE, W } from '../theme';

/** Debug frame of the SAFE band: outside area shaded, band outlined. */
export const SafeOverlay: React.FC<{ show?: boolean }> = ({ show = true }) => {
  if (!show) return null;
  const shade = 'rgba(255,40,80,0.16)';
  const r = (s: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', background: shade, ...s });
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={r({ left: 0, top: 0, width: W, height: SAFE.top })} />
      <div style={r({ left: 0, top: SAFE.bottom, width: W, height: H - SAFE.bottom })} />
      <div style={r({ left: 0, top: SAFE.top, width: SAFE.left, height: SAFE.bottom - SAFE.top })} />
      <div style={r({ left: SAFE.right, top: SAFE.top, width: W - SAFE.right, height: SAFE.bottom - SAFE.top })} />
      <div
        style={{
          position: 'absolute',
          left: SAFE.left,
          top: SAFE.top,
          width: SAFE.right - SAFE.left,
          height: SAFE.bottom - SAFE.top,
          outline: '2px dashed rgba(255,80,110,0.9)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: SAFE.left + 8,
          top: SAFE.top + 6,
          fontFamily: FONT,
          fontWeight: 600,
          fontSize: 22,
          color: 'rgba(255,120,140,0.95)',
        }}
      >
        SAFE {SAFE.left}–{SAFE.right} × {SAFE.top}–{SAFE.bottom}
      </div>
    </AbsoluteFill>
  );
};
