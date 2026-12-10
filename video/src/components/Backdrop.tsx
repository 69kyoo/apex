import React from 'react';
import { AbsoluteFill } from 'remotion';
import { C } from '../theme';

/** Near-black stage with a very soft top light and vignette. */
export const Backdrop: React.FC<{ tint?: string }> = ({ tint = 'rgba(255,255,255,0.045)' }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(ellipse 90% 55% at 50% 38%, ${tint} 0%, rgba(255,255,255,0) 70%), ${C.bg}`,
    }}
  />
);
