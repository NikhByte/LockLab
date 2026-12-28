import { Camera, EyeOff, Shield, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useCurrentFrame } from 'remotion';
import type { Level } from '../../../src/engine/types.ts';
import { DATABASES, LEVELS } from '../../../src/lib/cast.ts';
import { smarterTimings, snapshotCancels, stuckFilm, timings, wrongOf } from '../lib/films';
import { useLook } from '../look';
import { between, ease, steady, useSnap } from '../motion';
import { countAt, Dots } from '../parts/Dots';
import { Caption, Scene, useShape } from '../parts/Scene';
import { Stage } from '../parts/Stage';
import { Card, Cursor, Share, Switch } from '../parts/Ui';

// ---- 7. Every timing ----

export function EveryTiming() {
  return <Scene night caption={<Caption name="Text" headline="One lucky run proves nothing" sub="LockLab tries every possible timing." />}><EveryTimingPicture /></Scene>;
}
function EveryTimingPicture() {
  const frame = useCurrentFrame(), look = useLook(), { w, h } = useShape();
  const from = 34, length = 44, done = steady(frame, from, length), columns = 18, rows = timings.basic.length / columns;
  const dotsH = (w / columns) * rows, top = (h - dotsH - 150) / 2;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top }}>
      <div style={{ display: 'flex', alignItems: 'baseline', height: 130, fontWeight: 750, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', opacity: ease(frame, 10, 12) }}>
        <span style={{ fontSize: 120, lineHeight: 1, color: done > 0 ? look.bad : look.ink }}>{countAt(timings.basic, done)}</span>
        <span style={{ marginLeft: 24, fontSize: 54, letterSpacing: '-0.02em' }}>of {timings.basic.length} go wrong</span>
      </div>
      <div style={{ marginTop: 20 }}><Dots endings={timings.basic} w={w} columns={columns} from={6} revealFrom={from} revealLength={length} /></div>
    </div>
  );
}

// ---- 8. Protection ----

const ICONS: Record<Level, LucideIcon> = { READ_UNCOMMITTED: EyeOff, READ_COMMITTED: Shield, REPEATABLE_READ: Camera, SERIALIZABLE: ShieldCheck };

export function Protection() {
  return <Scene caption={<Caption name="Text" headline="Four levels of protection" sub="Pick one, see what still breaks." />}><ProtectionPicture /></Scene>;
}
function ProtectionPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const click = 56, picked = frame < click ? 'READ_COMMITTED' : 'REPEATABLE_READ', rowH = tall ? 150 : 138, gap = 18;
  const wrong = between(frame, click + 3, 18, timings.basic.filter(Boolean).length / timings.basic.length, 0);
  return (
    <>
      <div style={{ display: 'grid', gap }}>
        {LEVELS.map((l, i) => {
          const s = snap(frame, 5 + i * 4), on = l.id === picked, Icon = ICONS[l.id];
          return (
            <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 28, height: rowH, padding: '0 32px', borderRadius: 26, border: `4px solid ${on ? look.ink : look.line}`, background: on ? look.surface : look.stage, opacity: Math.min(1, s * 1.4), translate: `${(1 - s) * 80}px 0px` }}>
              <Icon size={58} strokeWidth={2.1} color={on ? look.ink : look.muted} />
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, fontSize: 44, fontWeight: 700, letterSpacing: '-0.02em' }}>{l.name}{l.id === DATABASES.postgres.usual && <span style={{ fontSize: 30, fontWeight: 500, letterSpacing: 0, color: look.muted }}>Usual in PostgreSQL</span>}</div>
                <div style={{ marginTop: 2, fontSize: 31, color: look.muted, whiteSpace: 'nowrap' }}>{SHORT[l.id]}</div>
              </div>
            </div>
          );
        })}
      </div>
      <Share wrong={wrong} text={wrongOf(frame < click + 3 ? timings.basic : timings.snapshotPostgres)} style={{ position: 'absolute', left: 0, right: 0, top: 4 * rowH + 3 * gap + (tall ? 64 : 52), opacity: ease(frame, 20, 12) }} />
      <div style={{ position: 'absolute', left: 0, top: 4 * rowH + 3 * gap + (tall ? 200 : 186), fontSize: 34, color: look.muted, opacity: ease(frame, click + 16, 12) }}>In {snapshotCancels} of them, someone has to try again.</div>
      <Cursor moves={[{ at: 22, x: w * 0.9, y: h * 0.8 }, { at: 50, x: w * 0.6, y: 2.55 * (rowH + gap) }, { at: 86, x: w * 0.82, y: 3.1 * (rowH + gap) }]} clicks={[click]} />
    </>
  );
}
// the app's own explanations, short enough for one line
const SHORT: Record<Level, string> = {
  READ_UNCOMMITTED: 'Everyone sees everything, even drafts.', READ_COMMITTED: 'You only see finished changes.',
  REPEATABLE_READ: 'You work from a photo of the data.', SERIALIZABLE: 'What you look at stays still.',
};

// ---- 9. Smarter steps ----

export function SmarterSteps() {
  return <Scene caption={<Caption name="Text" headline="Or fix the steps" sub="Check and take, in one go." />}><SmarterPicture /></Scene>;
}
function SmarterPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const click = 40, merge = ease(frame, click + 4, 16), blockH = 150, gap = 24, first = tall ? 260 : 230;
  const block = (text: string, y: number, extra: React.CSSProperties) => (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, height: blockH, borderRadius: 26, display: 'flex', alignItems: 'center', padding: '0 36px', fontSize: 44, fontWeight: 650, letterSpacing: '-0.02em', whiteSpace: 'nowrap', border: `4px solid ${look.people.T1.hue}`, background: look.surface, ...extra }}>{text}</div>
  );
  const y2 = first + (1 - merge) * (blockH + gap), s = snap(frame, click + 14);
  return (
    <>
      <Card style={{ position: 'absolute', left: 0, right: 0, top: tall ? 50 : 30, height: 150, display: 'flex', alignItems: 'center', gap: 30, padding: '0 36px', scale: 0.95 + snap(frame, 4) * 0.05 }}>
        <Switch onAt={click} /><span style={{ fontSize: 48, fontWeight: 700, letterSpacing: '-0.02em' }}>Smarter steps</span>
      </Card>
      {merge < 0.98 && <>
        {block('Look at the balance', first, { opacity: ease(frame, 8, 10) * (1 - merge * 0.6) })}
        {block('Take ₹5,000, using that number', y2, { opacity: ease(frame, 12, 10) * (1 - merge * 0.6) })}
      </>}
      {merge > 0.6 && block('Take ₹5,000, only if it is there', first + (blockH + gap) / 2 - 6, { height: blockH + 12, scale: 0.85 + s * 0.15, opacity: Math.min(1, s * 2), borderColor: look.good, background: `color-mix(in oklab, ${look.good} 12%, ${look.surface})` })}
      <Share wrong={between(frame, click + 14, 16, timings.basic.filter(Boolean).length / timings.basic.length, 0)} text={wrongOf(frame < click + 14 ? timings.basic : smarterTimings)} style={{ position: 'absolute', left: 0, right: 0, top: first + 2 * blockH + gap + (tall ? 110 : 90), opacity: ease(frame, 14, 12) }} />
      <Cursor moves={[{ at: 8, x: w * 0.7, y: h * 0.75 }, { at: 34, x: 92, y: (tall ? 50 : 30) + 86 }, { at: 70, x: w * 0.55, y: h * 0.9 }]} clicks={[click]} />
    </>
  );
}

// ---- 10. Stuck ----

export function Stuck() {
  return <Scene caption={<Caption name="Text" headline="Locks, queues and deadlocks" sub="Stuck? One of them gets cancelled." />}><StuckPicture /></Scene>;
}
function StuckPicture() {
  const { w, h } = useShape();
  return <Stage film={stuckFilm} beats={[{ at: 0, moment: 2 }, { at: 12, moment: 3 }, { at: 27, moment: 4 }, { at: 44, moment: 5 }, { at: 66, moment: 6 }]} w={w} h={h} />;
}

// ---- 11. PostgreSQL or MySQL ----

export function TwoDatabases() {
  return <Scene caption={<Caption name="Text" headline="PostgreSQL or MySQL?" sub="Same protection level. Very different ending." />}><TwoDatabasesPicture /></Scene>;
}
function TwoDatabasesPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const sides = [{ db: 'postgres', endings: timings.snapshotPostgres }, { db: 'mysql', endings: timings.snapshotMysql }] as const;
  const gap = 32, cw = tall ? w : (w - gap) / 2, ch = tall ? (h - gap) / 2 : h, inner = cw - 72;
  return (
    <>
      {sides.map(({ db, endings }, i) => {
        const s = snap(frame, 5 + i * 5), shown = ease(frame, 72, 12), wrong = endings.some(Boolean);
        return (
          <Card key={db} style={{ position: 'absolute', left: tall ? 0 : i * (cw + gap), top: tall ? i * (ch + gap) : 0, width: cw, height: ch, padding: '30px 34px', opacity: Math.min(1, s * 1.4), scale: 0.9 + s * 0.1, borderColor: shown > 0.5 ? (wrong ? look.bad : look.good) : look.line, borderWidth: 5 }}>
            <div style={{ display: 'flex', flexDirection: tall ? 'row' : 'column', justifyContent: 'space-between', gap: 8, alignItems: tall ? 'center' : 'flex-start' }}>
              <span style={{ fontSize: 54, fontWeight: 750, letterSpacing: '-0.03em' }}>{DATABASES[db].name}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 34, fontWeight: 600, color: look.muted }}><Camera size={38} /> Snapshot</span>
            </div>
            <div style={{ marginTop: tall ? 18 : 34 }}><Dots endings={endings} w={inner} columns={tall ? 28 : 14} from={14 + i * 4} revealFrom={36} revealLength={30} /></div>
            <div style={{ position: 'absolute', left: 34, bottom: tall ? 24 : 30, fontSize: tall ? 50 : 42, fontWeight: 750, letterSpacing: '-0.025em', whiteSpace: 'nowrap', color: wrong ? look.bad : look.good, opacity: shown, translate: `0px ${(1 - shown) * 18}px` }}>{wrongOf(endings)}</div>
          </Card>
        );
      })}
    </>
  );
}
