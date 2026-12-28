import { Easing, interpolate, spring, useVideoConfig } from 'remotion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const OUT = Easing.bezier(0.22, 1, 0.36, 1);

// 0 to 1 and settled, without a bounce
export const ease = (frame: number, at: number, length = 14): number => interpolate(frame, [at, at + length], [0, 1], { ...clamp, easing: OUT });
export const between = (frame: number, at: number, length: number, from: number, to: number): number => from + (to - from) * ease(frame, at, length);
export const steady = (frame: number, at: number, length: number): number => interpolate(frame, [at, at + length], [0, 1], clamp);

// 0 to 1 with a small bounce, for things that snap into place
export function useSnap() {
  const { fps } = useVideoConfig();
  return (frame: number, at: number): number => (frame < at ? 0 : spring({ frame: frame - at, fps, config: { damping: 13, stiffness: 190, mass: 0.7 } }));
}

// Up and back to 0, for a press or a flash
export const pulse = (frame: number, at: number, length = 12): number => interpolate(frame, [at, at + length / 3, at + length], [0, 1, 0], clamp);
