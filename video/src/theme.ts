import { Easing, staticFile } from 'remotion';

export const W = 1080;
export const H = 1920;
export const FPS = 30;

/** Important text must stay within this band (px on the 1080×1920 canvas). */
export const SAFE = { top: 230, bottom: 1536, left: 60, right: 950 };

/**
 * Palette. copper / pcb / signal come from the site's own index.html :root
 * (--copper, --mask, --signal); neon is the casino accent.
 */
export const C = {
  bg: '#07090b',
  ink: '#f5f5f7',
  mute: '#86868b',
  copper: '#E3A15E',
  pcb: '#0A3427',
  signal: '#5BF0E0',
  neon: '#a855f7',
};

export const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";

/** cubic-bezier(.16,1,.3,1) – the "expo out" curve used for all UI motion. */
export const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const easeInOut = Easing.bezier(0.45, 0, 0.55, 1);

/** Critically damped spring – no overshoot wobble. */
export const SPRING_UI = { damping: 200, stiffness: 120, mass: 1 } as const;

/** 104 BPM → frames per beat at 30 fps. */
export const BEAT_FRAMES = (60 / 104) * FPS;

/** Horizontally centred text column that stays inside SAFE (130 … 950). */
export const TEXT_COL = { left: W - SAFE.right, width: SAFE.right - (W - SAFE.right) };

/** 'clips/chat.mp4' → staticFile('clips/chat.mp4'); absolute / http(s) URLs pass through. */
export const resolveSrc = (src: string) =>
  /^(https?:|data:|blob:|\/)/.test(src) ? src : staticFile(src);
