import { ArrowLeft, ArrowRight, ArrowLeftRight, Banknote, CreditCard, Landmark, Play, RotateCcw, ShoppingCart, Smartphone, Stethoscope, Tag, type LucideIcon } from 'lucide-react';
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { scenarios } from '../../../src/engine/scenarios.ts';
import { castOf, rupees } from '../../../src/lib/cast.ts';
import { tell } from '../../../src/lib/tell.ts';
import type { TxId } from '../../../src/engine/types.ts';
import { spendFilm, waitFilm } from '../lib/films';
import { light, LookProvider, SANS, useLook, usePerson } from '../look';
import { ease, pulse, steady, useSnap } from '../motion';
import { Caption, Scene, useShape } from '../parts/Scene';
import { beatAt, Stage, Track, TRACK_LANE, type Beat } from '../parts/Stage';
import { Button, Card, Cursor, KeyCap } from '../parts/Ui';

// ---- 1. Two cash machines pay out the same money ----

function Machine({ tx, x, y, w, h, payAt }: { tx: TxId; x: number; y: number; w: number; h: number; payAt: number }) {
  const frame = useCurrentFrame(), look = useLook(), person = usePerson(tx), snap = useSnap();
  const out = ease(frame, payAt, 20), here = snap(frame, tx === 'T1' ? 4 : 8);
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, scale: 0.86 + here * 0.14, opacity: Math.min(1, here * 1.5) }}>
      <div style={{ position: 'absolute', left: w * 0.13, width: w * 0.74, top: h * 0.6, height: h * 0.44, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, height: 150, bottom: 0, translate: `0px ${-(1 - out) * 245}px`, borderRadius: 16, background: '#cfe9d3', border: '4px solid #1b6b36', color: '#1b6b36', display: 'grid', placeItems: 'center', fontSize: 56, fontWeight: 800, letterSpacing: '-0.02em' }}>₹5,000</div>
      </div>
      <div style={{ position: 'absolute', inset: 0, height: h * 0.66, borderRadius: 34, border: `5px solid ${person.hue}`, background: person.tint, padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 46, fontWeight: 700 }}>
          <span style={{ display: 'grid', placeItems: 'center', width: 72, height: 72, borderRadius: 18, background: person.hue, color: look.surface }}><Banknote size={46} strokeWidth={2.2} /></span>ATM {tx === 'T1' ? 1 : 2}
        </div>
        <div style={{ borderRadius: 20, background: look.sunken, padding: '20px 24px', fontSize: 34, color: look.muted, fontWeight: 500 }}>Balance<div style={{ fontSize: 58, fontWeight: 750, color: look.ink, letterSpacing: '-0.02em' }}>₹5,000</div></div>
        <div style={{ height: 14, borderRadius: 10, background: look.sunken, boxShadow: `inset 0 3px 0 ${look.edge}` }} />
      </div>
    </div>
  );
}

// Starts with everything already there, because apps like to use the first frame as the cover.
export function Hook() {
  return (
    <Sequence from={-30} name="Already there">
      <Scene night caption={<Caption name="Text" headline="Two ATMs. One account." sub="Both pay out. Nobody notices." />}><HookPicture /></Scene>
    </Sequence>
  );
}
function HookPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h } = useShape();
  const mw = (w - 60) / 2, mh = 620, y = (h - 880) / 2 + 20, paid = 62, bad = snap(frame, paid + 16), shake = pulse(frame, paid + 16, 16) * Math.sin(frame * 2.2) * 10;
  const total = Math.round(steady(frame, paid, 16) * 10) * 1000;
  return (
    <>
      <Machine tx="T1" x={0} y={y} w={mw} h={mh} payAt={paid - 4} />
      <Machine tx="T2" x={mw + 60} y={y} w={mw} h={mh} payAt={paid} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: y + mh + 50, height: 160, borderRadius: 34, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 44px', background: bad > 0 ? look.bad : look.surface, color: bad > 0 ? look.bg : look.ink, translate: `${shake}px 0px`, scale: 0.97 + Math.max(ease(frame, 10, 14) * 0.03, 0), opacity: ease(frame, 10, 12) }}>
        <span style={{ fontSize: 40, fontWeight: 600 }}>The account had<br /><b style={{ fontSize: 52 }}>₹5,000</b></span>
        <span style={{ fontSize: 40, fontWeight: 600, textAlign: 'right' }}>Paid out<br /><b style={{ fontSize: 60, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{rupees(total)}</b></span>
      </div>
    </>
  );
}

// ---- 2. The name ----

export function Logo({ size, at = 0 }: { size: number; at?: number }) {
  const frame = useCurrentFrame(), snap = useSnap(), s = snap(frame, at);
  return <Img src={staticFile('logo.svg')} style={{ width: size, height: size, scale: s, rotate: `${(1 - s) * -14}deg`, borderRadius: size * 0.22 }} />;
}

export function Meet() {
  const { tall } = useShape();
  return (
    <LookProvider value={light}>
      <AbsoluteFill style={{ background: light.bg, fontFamily: SANS, alignItems: 'center', justifyContent: 'center', gap: 64, padding: tall ? 80 : 0 }}>
        <Logo size={tall ? 340 : 300} at={6} />
        <Caption name="Text" headline="Meet LockLab" sub="Watch data go wrong, one step at a time" center />
      </AbsoluteFill>
    </LookProvider>
  );
}

// ---- 3. The picture ----

export function EveryStep() {
  return <Scene caption={<Caption name="Text" headline="See every step" sub="Who looks, who changes, who waits." />}><EveryStepPicture /></Scene>;
}
function EveryStepPicture() {
  const { w, h } = useShape();
  const beats: Beat[] = [{ at: 0, moment: 2 }, { at: 14, moment: 3 }, { at: 31, moment: 4 }, { at: 48, moment: 5 }, { at: 65, moment: 6 }, { at: 84, moment: 8 }, { at: 104, moment: 11 }];
  return <Stage film={waitFilm} beats={beats} w={w} h={h} />;
}

// ---- 4. One sentence per step ----

export function PlainWords() {
  return <Scene caption={<Caption name="Text" headline="Told in plain words" sub="Next, back, play, or arrow keys." />}><PlainWordsPicture /></Scene>;
}
function PlainWordsPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const beats: Beat[] = [{ at: 0, moment: 3 }, { at: 24, moment: 4 }, { at: 46, moment: 5 }, { at: 68, moment: 6 }];
  const { at, moment } = beatAt(beats, frame), presses = beats.slice(1).map((b) => b.at), t = at === 0 ? 1 : ease(frame, at, 9);
  return (
    <div style={{ height: h, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 56 }}>
      <Card style={{ width: w, padding: '44px 48px', height: tall ? 520 : 460, display: 'flex', flexDirection: 'column', scale: 0.95 + snap(frame, 4) * 0.05 }}>
        <div style={{ fontSize: 38, fontWeight: 600, color: look.muted, fontVariantNumeric: 'tabular-nums' }}>Step {moment} of {spendFilm.states.length - 1}</div>
        <div style={{ marginTop: 18, flex: 1, fontSize: 64, fontWeight: 650, lineHeight: 1.16, letterSpacing: '-0.025em', textWrap: 'balance', opacity: t, translate: `0px ${(1 - t) * 22}px` }}>{tell(spendFilm.sc, spendFilm.steps, spendFilm.states[moment]!)}</div>
        <div style={{ display: 'flex', gap: 20 }}>
          <Button icon={RotateCcw} style={{ padding: 0, width: 92 }} /><Button icon={Play} style={{ padding: 0, width: 92 }} />
          <Button icon={ArrowLeft} style={{ marginLeft: 'auto' }}>Back</Button><Button main pressAt={presses[0]!}>Next <ArrowRight size={42} /></Button>
        </div>
      </Card>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 26, opacity: ease(frame, 10, 12) }}>
        <KeyCap pressAt={[]}><ArrowLeft size={48} /></KeyCap><KeyCap pressAt={presses.slice(1)}><ArrowRight size={48} /></KeyCap><KeyCap wide pressAt={[]}>Space</KeyCap>
      </div>
    </div>
  );
}

// ---- 5. Back to any moment ----

export function AnyMoment() {
  return <Scene caption={<Caption name="Text" headline="Jump to any moment" sub="Click a step to go there." />}><AnyMomentPicture /></Scene>;
}
function AnyMomentPicture() {
  const frame = useCurrentFrame(), snap = useSnap(), { w, h } = useShape();
  const click = 46, moment = frame < click ? 10 : 4;
  const trackH = 2 * TRACK_LANE + 36, stageH = h - trackH - 40, k = stageH / 730, cell = (w - 60) / spendFilm.steps.length;
  const stop = { x: 30 + 3.5 * cell + 4, y: stageH + 40 + 18 + TRACK_LANE + 52 };
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: stageH, overflow: 'hidden' }}>
        <div style={{ transformOrigin: 'top left', scale: k, width: w / k }}><Stage bare film={spendFilm} beats={[{ at: 0, moment: 10 }, { at: click, moment: 4 }]} w={w / k} h={730} /></div>
      </div>
      <div style={{ position: 'absolute', left: 0, top: stageH + 40, scale: 0.94 + snap(frame, 4) * 0.06 }}><Track film={spendFilm} moment={moment} w={w} /></div>
      <Cursor moves={[{ at: 10, x: w * 0.85, y: h * 0.62 }, { at: 40, ...stop }, { at: 84, x: stop.x + 60, y: stop.y + 70 }]} clicks={[click]} />
    </>
  );
}

// ---- 6. The stories ----

const FACES: Record<string, LucideIcon> = { 'lost-update': Banknote, 'dirty-read': CreditCard, 'non-repeatable': Tag, phantom: ShoppingCart, 'write-skew': Stethoscope, deadlock: ArrowLeftRight };
const SIDES: Record<string, LucideIcon> = { 'lost-update': Landmark, 'dirty-read': Smartphone };

export function SixStories() {
  return <Scene caption={<Caption name="Text" headline="Six real database bugs" sub="Each one a short story." />}><SixStoriesPicture /></Scene>;
}
function SixStoriesPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const gap = 26, cw = (w - gap) / 2, ch = ((tall ? h : h) - 2 * gap) / 3;
  return (
    <>
      {scenarios.map((sc, i) => {
        const at = 6 + i * 4, s = snap(frame, at), turn = 40 + i * 7, bad = snap(frame, turn), Icon = FACES[sc.id]!, Side = SIDES[sc.id];
        const person = look.people[(['T1', 'T2', 'T3', 'T4', 'T1', 'T2'] as const)[i]!];
        return (
          <div key={sc.id} style={{ position: 'absolute', left: (i % 2) * (cw + gap), top: Math.floor(i / 2) * (ch + gap), width: cw, height: ch, borderRadius: 30, border: `4px solid ${bad > 0.4 ? look.bad : look.line}`, background: look.surface, padding: 30, opacity: Math.min(1, s * 1.4), scale: 0.8 + s * 0.2, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <span style={{ display: 'grid', placeItems: 'center', width: 84, height: 84, borderRadius: 22, background: person.hue, color: look.surface, rotate: `${pulse(frame, turn - 4, 14) * -12}deg` }}><Icon size={50} strokeWidth={2.2} /></span>
              {Side && <Side size={50} color={look.muted} strokeWidth={2} />}
            </div>
            <div>
              <div style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.08 }}>{sc.title}</div>
              <div style={{ marginTop: 10, height: tall ? 112 : 76, fontSize: 31, lineHeight: 1.2, fontWeight: 600, color: look.bad, opacity: Math.min(1, bad), translate: `0px ${(1 - Math.min(1, bad)) * 16}px` }}>{castOf(sc).broken.split('.')[0]}.</div>
            </div>
          </div>
        );
      })}
    </>
  );
}
