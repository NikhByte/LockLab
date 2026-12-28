import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useCurrentFrame } from 'remotion';
import { useLook } from '../look';
import { ease, pulse } from '../motion';

// The app's buttons, switches and cards, a size bigger so they read on a phone.

export function Card({ style, children }: { style?: CSSProperties; children: ReactNode }) {
  const look = useLook();
  return <div style={{ background: look.surface, border: `3px solid ${look.line}`, borderRadius: 28, ...style }}>{children}</div>;
}

export function Button({ icon: Icon, main = false, pressAt, style, children }: { icon?: LucideIcon; main?: boolean; pressAt?: number; style?: CSSProperties; children?: ReactNode }) {
  const frame = useCurrentFrame(), look = useLook();
  const down = pressAt === undefined ? 0 : pulse(frame, pressAt, 9);
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 14, height: 92, padding: '0 34px', borderRadius: 20, fontSize: 38, fontWeight: 600, whiteSpace: 'nowrap',
      background: main ? look.ink : look.surface, color: main ? look.bg : look.ink, border: `3px solid ${main ? look.ink : look.edge}`,
      scale: 1 - down * 0.07, boxShadow: `0 0 0 ${down * 12}px color-mix(in oklab, ${look.ink} 16%, transparent)`, ...style,
    }}>{Icon && <Icon size={42} strokeWidth={2.3} />}{children}</div>
  );
}

export function KeyCap({ pressAt, wide = false, children }: { pressAt: number[]; wide?: boolean; children: ReactNode }) {
  const frame = useCurrentFrame(), look = useLook();
  const down = Math.max(0, ...pressAt.map((at) => pulse(frame, at, 9)));
  return (
    <div style={{
      display: 'grid', placeItems: 'center', height: 96, width: wide ? 230 : 104, borderRadius: 20, fontSize: 38, fontWeight: 600, color: look.ink, background: look.surface,
      border: `3px solid ${look.edge}`, borderBottomWidth: 3 + (1 - down) * 9, translate: `0px ${down * 9}px`,
    }}>{children}</div>
  );
}

export function Switch({ onAt }: { onAt: number }) {
  const frame = useCurrentFrame(), look = useLook(), on = ease(frame, onAt, 9);
  return (
    <div style={{ position: 'relative', width: 112, height: 64, borderRadius: 40, flexShrink: 0, border: `4px solid ${on > 0.5 ? look.ink : look.edge}`, background: on > 0.5 ? look.ink : look.surface }}>
      <div style={{ position: 'absolute', top: 6, left: 7 + on * 47, width: 44, height: 44, borderRadius: 30, background: on > 0.5 ? look.bg : look.edge }} />
    </div>
  );
}

// "240 of 252 go wrong", with the bar above it
export function Share({ wrong, text, style }: { wrong: number; text: string; style?: CSSProperties }) {
  const look = useLook();
  return (
    <div style={style}>
      <div style={{ display: 'flex', gap: 6, height: 30, borderRadius: 20, overflow: 'hidden' }}>
        {wrong > 0.004 && <div style={{ width: `${wrong * 100}%`, background: look.bad }} />}
        <div style={{ flex: 1, background: look.good }} />
      </div>
      <div style={{ marginTop: 20, fontSize: 56, fontWeight: 700, letterSpacing: '-0.02em', color: text.startsWith('All') ? look.good : look.bad, fontVariantNumeric: 'tabular-nums' }}>{text}</div>
    </div>
  );
}

export type Move = { at: number; x: number; y: number };

// The mouse. Glides from stop to stop and presses at the given frames.
export function Cursor({ moves, clicks = [] }: { moves: Move[]; clicks?: number[] }) {
  const frame = useCurrentFrame(), look = useLook();
  let { x, y } = moves[0]!;
  for (const [i, m] of moves.entries()) if (i > 0) { const t = ease(frame, m.at - 16, 16); x += (m.x - x) * t; y += (m.y - y) * t; }
  const down = Math.max(0, ...clicks.map((at) => pulse(frame, at, 9)));
  const ring = clicks.find((at) => frame >= at && frame < at + 14);
  return (
    <div style={{ position: 'absolute', left: x, top: y, zIndex: 20, opacity: ease(frame, moves[0]!.at, 8) }}>
      {ring !== undefined && <div style={{ position: 'absolute', left: -46, top: -46, width: 92, height: 92, borderRadius: 60, border: `6px solid ${look.ink}`, scale: 0.4 + ease(frame, ring, 14) * 0.9, opacity: 1 - ease(frame, ring, 14) }} />}
      <svg width="62" height="76" viewBox="0 0 31 38" style={{ scale: 1 - down * 0.16, transformOrigin: 'top left', overflow: 'visible' }}>
        <path d="M2 2 L2 28 L9 21.5 L13.6 32.5 L18.8 30.3 L14.2 19.5 L23.5 19 Z" fill={look.ink} stroke={look.surface} strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
