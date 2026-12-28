import type { ReactNode } from 'react';
import { AbsoluteFill, Interactive, useCurrentFrame, useVideoConfig, type InteractivitySchema } from 'remotion';
import { dark, light, LookProvider, SANS, useLook } from '../look';
import { ease } from '../motion';

// Wide: words on the left, picture on the right. Tall: words above, picture below, both clear of the
// buttons that Reels and Shorts put on top.
export function useShape() {
  const { width, height } = useVideoConfig();
  const tall = height > width;
  return tall ? { tall, x: 80, y: 640, w: 920, h: 1000 } : { tall, x: 820, y: 100, w: 1020, h: 880 };
}

const captionSchema = {
  headline: { type: 'string', default: '', description: 'Headline' },
  sub: { type: 'string', default: '', description: 'Subtext' },
} as const satisfies InteractivitySchema;

function CaptionInner({ headline, sub, center = false, style }: { headline: string; sub: string; center?: boolean; style?: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const look = useLook(), { tall } = useShape();
  const words = headline.split(' ');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: tall ? 28 : 30, textAlign: center ? 'center' : 'left', color: look.ink, ...style }}>
      <h1 style={{ margin: 0, fontSize: tall ? 124 : 104, fontWeight: 750, lineHeight: 1.02, letterSpacing: '-0.035em', textWrap: 'balance' }}>
        {words.map((word, i) => {
          const t = ease(frame, 5 + i * 2.5, 16);
          return <span key={i}><span style={{ display: 'inline-block', opacity: t, translate: `0px ${(1 - t) * 46}px` }}>{word}</span>{i < words.length - 1 && ' '}</span>;
        })}
      </h1>
      <p style={{ margin: 0, fontSize: tall ? 54 : 46, fontWeight: 500, lineHeight: 1.22, letterSpacing: '-0.01em', color: look.muted, textWrap: 'balance', opacity: ease(frame, 14, 16), translate: `0px ${(1 - ease(frame, 14, 16)) * 24}px` }}>{sub}</p>
    </div>
  );
}

// The words of a scene. Click them in the Studio to change them.
export const Caption = Interactive.create({ Component: CaptionInner, layout: 'none', schema: captionSchema });

export function Scene({ caption, night = false, children }: { caption: ReactNode; night?: boolean; children: ReactNode }) {
  const { tall, x, y, w, h } = useShape();
  const look = night ? dark : light;
  return (
    <LookProvider value={look}>
      <AbsoluteFill style={{ background: look.bg, fontFamily: SANS, color: look.ink }}>
        <div style={tall ? { position: 'absolute', left: 80, right: 80, top: 170, height: 420, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }
          : { position: 'absolute', left: 96, width: 660, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>{caption}</div>
        <div style={{ position: 'absolute', left: x, top: y, width: w, height: h }}>{children}</div>
      </AbsoluteFill>
    </LookProvider>
  );
}
