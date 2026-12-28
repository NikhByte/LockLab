import { ArrowLeft, ArrowRight, ChevronUp, CircleCheck, Copy, Link, Lock, Moon, Sun, Undo2 } from 'lucide-react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { committedAt } from '../../../src/engine/mvcc.ts';
import { DATABASES } from '../../../src/lib/cast.ts';
import { toSql } from '../../../src/lib/sql.ts';
import { sqlScript } from '../../../src/lib/sqlScript.ts';
import { seat, spend, spendFilm } from '../lib/films';
import { dark, light, LookProvider, MONO, SANS, useLook } from '../look';
import { between, ease, pulse, steady, useSnap } from '../motion';
import { Caption, Scene, useShape } from '../parts/Scene';
import { Stage } from '../parts/Stage';
import { Button, Card, Cursor, KeyCap } from '../parts/Ui';
import { Logo } from './watch';

const NIGHT = { background: dark.stage, color: dark.ink, border: `3px solid ${dark.line}`, borderRadius: 28 } as const;

// Types a line, letter by letter, with the SQL words in colour
function Typed({ text, at, speed = 2.6 }: { text: string; at: number; speed?: number }) {
  const frame = useCurrentFrame(), shown = text.slice(0, Math.max(0, Math.floor((frame - at) * speed)));
  return <>{shown.split(/(\b[A-Z]{2,}\b|--.*)/).map((part, i) => <span key={i} style={{ color: part.startsWith('--') ? dark.muted : /^[A-Z]{2,}$/.test(part) ? dark.people.T1.text : dark.ink }}>{part}</span>)}{shown.length > 0 && shown.length < text.length && <span style={{ background: dark.ink }}>&nbsp;</span>}</>;
}

// ---- 18. Under the hood ----

export function UnderTheHood() {
  return <Scene caption={<Caption name="Text" headline="Look under the hood" sub="Real SQL, locks and row versions." />}><UnderTheHoodPicture /></Scene>;
}
function UnderTheHoodPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, tall } = useShape();
  const mine = spend.steps.filter((s) => s.tx === 'T1' && s.op.kind !== 'BEGIN'), lines = mine.map((s) => toSql(s.op, spend).sql.replace(/^INSERT INTO (\w+) .*$/, 'INSERT INTO $1 …;').replace(' WHERE id = 1;', (end) => (s.op.kind === 'WRITE' ? `\n ${end}` : end)));
  const starts = [8, 22, 42, 58], sqlH = tall ? 400 : 336, gap = 24, paneH = tall ? 300 : 268, cw = (w - gap) / 2, listTop = sqlH + paneH + 2 * gap, rowH = tall ? 104 : 92;
  const now = spendFilm.states[frame < 62 ? 6 : 7]!, versions = now.versions.filter((v) => v.key === 'balance');
  const up = ease(frame, 88, 10) - ease(frame, 110, 10), rows = ['Look at the balance', 'Take the money'];
  const title = { fontSize: 36, fontWeight: 700, letterSpacing: '-0.02em' } as const;
  return (
    <>
      <div style={{ ...NIGHT, position: 'absolute', left: 0, right: 0, top: 0, height: sqlH, padding: '30px 34px', fontFamily: MONO, fontSize: tall ? 31 : 32, lineHeight: tall ? '58px' : '55px', scale: 0.95 + snap(frame, 4) * 0.05, overflow: 'hidden' }}>
        {lines.map((line, i) => <div key={i} style={{ whiteSpace: 'pre-wrap', textIndent: 0 }}><Typed text={line} at={starts[i]!} speed={3} /></div>)}
      </div>
      <Card style={{ position: 'absolute', left: 0, top: sqlH + gap, width: cw, height: paneH, padding: '22px 26px', opacity: ease(frame, 18, 10) }}>
        <div style={title}>Row versions</div>
        <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          {versions.map((v, i) => {
            const at = i === 0 ? 20 : 36, s = snap(frame, at), final = committedAt(now, v) !== null;
            if (frame < at) return null;
            return <div key={v.id} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', height: 72, padding: '12px 20px', borderRadius: 16, border: `3px ${final ? 'solid' : 'dashed'} ${final ? look.line : look.people.T1.hue}`, scale: 0.7 + s * 0.3, opacity: Math.min(1, s * 2) }}><b style={{ fontFamily: MONO, fontSize: 36 }}>{v.value}</b><span style={{ fontSize: 28, color: look.muted }}>{v.by === 'SETUP' ? 'from the start' : final ? 'final' : 'draft'}</span></div>;
          })}
        </div>
      </Card>
      <Card style={{ position: 'absolute', left: cw + gap, top: sqlH + gap, width: cw, height: paneH, padding: '22px 26px', opacity: ease(frame, 22, 10) }}>
        <div style={title}>Locks</div>
        <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          {frame < 62 ? ['balance', 'cash_out'].map((key, i) => {
            const at = 34 + i * 12, s = snap(frame, at);
            return frame < at ? null : <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 14, height: 72, padding: '0 20px', borderRadius: 16, border: `3px solid ${look.people.T1.hue}`, background: `color-mix(in oklab, ${look.people.T1.hue} 13%, ${look.surface})`, color: look.people.T1.text, fontSize: 32, fontWeight: 650, scale: 0.7 + s * 0.3 }}><Lock size={32} strokeWidth={2.5} />ATM 1<span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 28 }}>{key}</span></div>;
          }) : <div style={{ fontSize: 33, color: look.muted, opacity: ease(frame, 62, 8), paddingTop: 10 }}>All free again.</div>}
        </div>
      </Card>
      {rows.map((text, i) => (
        <div key={text} style={{ position: 'absolute', left: 0, width: w - (tall ? 230 : 250), top: listTop + (i === 0 ? up : 1 - up) * (rowH + 14), height: rowH, borderRadius: 20, border: `4px solid ${i === 1 && up > 0.05 ? look.ink : look.line}`, background: look.surface, display: 'flex', alignItems: 'center', padding: '0 28px', fontSize: 38, fontWeight: 650, letterSpacing: '-0.015em', zIndex: i, opacity: ease(frame, 30 + i * 3, 10) }}>{text}{i === 1 && <ChevronUp size={46} strokeWidth={2.4} style={{ marginLeft: 'auto', scale: 1 - pulse(frame, 86, 9) * 0.3 }} />}</div>
      ))}
      <Button icon={Undo2} pressAt={107} style={{ position: 'absolute', right: 0, top: listTop + (2 * rowH + 14 - 92) / 2, padding: '0 28px', opacity: ease(frame, 34, 10) }}>Undo</Button>
    </>
  );
}

// ---- 19. Take it along ----

export function ShareAndExport() {
  return <Scene caption={<Caption name="Text" headline="Share it or export it" sub="One link, or SQL to run." />}><ShareAndExportPicture /></Scene>;
}
function ShareAndExportPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, tall } = useShape();
  const topH = tall ? 470 : 412, press1 = 14, fly = ease(frame, press1 + 6, 18), phoneW = 300, phoneX = w - phoneW - 20, arrived = snap(frame, press1 + 20), press2 = 48;
  const script = sqlScript(seat, seat.steps, 'READ_COMMITTED').split('\n').filter((l) => l && l.length < 46 && !l.startsWith('-- Rule')).slice(0, tall ? 7 : 6);
  return (
    <>
      <Button icon={Link} pressAt={press1} style={{ position: 'absolute', left: 0, top: topH / 2 - 46, scale: 0.9 + snap(frame, 4) * 0.1 }}>{frame > press1 + 3 ? 'Link copied' : 'Copy link'}</Button>
      <svg width={w} height={topH} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}><path d={`M 330 ${topH / 2} H ${phoneX}`} stroke={look.line} strokeWidth={6} strokeDasharray="4 20" strokeLinecap="round" /></svg>
      {fly > 0 && fly < 0.97 && <div style={{ position: 'absolute', left: 330 + fly * (phoneX - 330), top: topH / 2, translate: '-50% -50%', height: 66, padding: '0 24px', borderRadius: 40, background: look.people.T1.hue, color: '#fff', display: 'flex', alignItems: 'center', fontFamily: MONO, fontSize: 30, fontWeight: 600 }}>#lab=N4Ig…</div>}
      <div style={{ position: 'absolute', left: phoneX, top: 0, width: phoneW, height: topH - 20, borderRadius: 50, border: `10px solid ${look.ink}`, background: look.bg, overflow: 'hidden', scale: 0.96 + arrived * 0.04 }}>
        <div style={{ opacity: Math.min(1, arrived), width: 720, transformOrigin: 'top left', scale: (phoneW - 20) / 720, padding: 22 }}><div style={{ width: 676 }}><Stage bare film={spendFilm} beats={[{ at: 0, moment: 10 }]} w={676} h={(topH - 40) * 720 / (phoneW - 20) - 44} /></div></div>
      </div>
      <Button icon={Copy} pressAt={press2} style={{ position: 'absolute', left: 0, top: topH + 14 }}>{frame > press2 + 3 ? 'SQL copied' : 'Copy as SQL'}</Button>
      <div style={{ position: 'absolute', right: 0, top: topH + 14, height: 92, display: 'flex', gap: 14, alignItems: 'center' }}>{(['postgres', 'mysql'] as const).map((db, i) => <span key={db} style={{ fontSize: 33, fontWeight: 600, padding: '12px 22px', borderRadius: 40, border: `3px solid ${look.line}`, background: look.surface, opacity: ease(frame, press2 + 6 + i * 5, 9) }}>{DATABASES[db].name}</span>)}</div>
      <div style={{ ...NIGHT, position: 'absolute', left: 0, right: 0, top: topH + 128, bottom: 0, padding: '26px 32px', fontFamily: MONO, fontSize: tall ? 28 : 29, lineHeight: '46px', overflow: 'hidden', whiteSpace: 'pre', opacity: ease(frame, press2 - 8, 10) }}>
        {script.map((line, i) => <div key={i}><Typed text={line} at={press2 + 5 + i * 5} speed={6} /></div>)}
      </div>
    </>
  );
}

// ---- 20. Everywhere ----

export function Everywhere() {
  return <Scene caption={<Caption name="Text" headline="Dark mode. Phone. Keyboard." sub="Saved in your browser. No login." />}><EverywherePicture /></Scene>;
}
function AppMock({ night, w, h, design }: { night: boolean; w: number; h: number; design: number }) {
  const look = night ? dark : light, k = w / design;
  return (
    <LookProvider value={look}>
      <div style={{ position: 'absolute', inset: 0, background: look.bg, color: look.ink, overflow: 'hidden' }}>
        <div style={{ width: design, height: h / k, scale: k, transformOrigin: 'top left', padding: 28, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, height: 64, fontSize: 42, fontWeight: 700, letterSpacing: '-0.02em' }}><Logo size={60} at={-40} />LockLab<span style={{ marginLeft: 'auto', display: 'flex' }}>{night ? <Sun size={46} /> : <Moon size={46} />}</span></div>
          <Stage film={spendFilm} beats={[{ at: -99, moment: 8 }, { at: 78, moment: 9 }, { at: 92, moment: 10 }]} w={design - 56} h={h / k - 64 - 24 - 56} />
        </div>
      </div>
    </LookProvider>
  );
}
function EverywherePicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h } = useShape();
  const flip = 22, small = ease(frame, 48, 18), frameH = h - 150, mw = between(frame, 48, 18, w, 440), design = between(frame, 48, 18, 1400, 820);
  const r = ease(frame, flip, 20) * 1500;
  return (
    <>
      <div style={{ position: 'absolute', left: (w - mw) / 2, top: 0, width: mw, height: frameH, borderRadius: 34 + small * 30, border: `${8 + small * 5}px solid ${look.ink}`, overflow: 'hidden', background: look.bg, scale: 0.94 + snap(frame, 4) * 0.06 }}>
        <AppMock night={false} w={mw - 16} h={frameH - 16} design={design} />
        {r > 0 && <div style={{ position: 'absolute', inset: 0, clipPath: `circle(${r}px at ${mw - 80}px 60px)` }}><AppMock night w={mw - 16} h={frameH - 16} design={design} /></div>}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'center', gap: 24, opacity: ease(frame, 66, 10), translate: `0px ${(1 - ease(frame, 66, 12)) * 40}px` }}>
        <KeyCap pressAt={[]}><ArrowLeft size={48} /></KeyCap><KeyCap pressAt={[76, 90]}><ArrowRight size={48} /></KeyCap><KeyCap wide pressAt={[]}>Space</KeyCap>
      </div>
      {frame < 46 && <Cursor moves={[{ at: 4, x: w * 0.6, y: h * 0.6 }, { at: 19, x: w - 78, y: 66 }]} clicks={[flip - 1]} />}
    </>
  );
}

// ---- 21. The real ones ----

// What npm run compare counted on each database, see docs/REAL-DATABASES.md
const COMPARED = 44_964;

export function RealDatabases() {
  return <Scene night caption={<Caption name="Text" headline="Checked against real databases" sub="44,964 timings each on PostgreSQL and MySQL." />}><RealDatabasesPicture /></Scene>;
}
function RealDatabasesPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { h } = useShape();
  const gap = 36, ch = (h - gap) / 2;
  return (
    <>
      {(['postgres', 'mysql'] as const).map((db, i) => {
        const s = snap(frame, 6 + i * 6), run = steady(frame, 14 + i * 4, 52), eased = 1 - (1 - run) ** 3, over = snap(frame, 68 + i * 4);
        return (
          <Card key={db} style={{ position: 'absolute', left: 0, right: 0, top: i * (ch + gap), height: ch, padding: '38px 46px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', opacity: Math.min(1, s * 1.5), translate: `0px ${(1 - s) * 70}px`, borderColor: over > 0.5 ? look.good : look.line }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 54, fontWeight: 700, letterSpacing: '-0.03em' }}>{DATABASES[db].name}<span style={{ display: 'flex', color: look.good, scale: over }}><CircleCheck size={82} strokeWidth={2.2} /></span></div>
            <div style={{ fontSize: 168, lineHeight: 1, fontWeight: 760, letterSpacing: '-0.05em', fontVariantNumeric: 'tabular-nums' }}>{Math.round(eased * COMPARED).toLocaleString('en-US')}</div>
            <div style={{ height: 18, borderRadius: 10, background: look.sunken, overflow: 'hidden' }}><div style={{ height: '100%', width: `${eased * 100}%`, borderRadius: 10, background: over > 0.5 ? look.good : look.ink }} /></div>
          </Card>
        );
      })}
    </>
  );
}

// ---- 22. The end ----

export function TryIt() {
  const { tall } = useShape();
  return (
    <LookProvider value={dark}>
      <AbsoluteFill style={{ background: dark.bg, fontFamily: SANS, color: dark.ink, alignItems: 'center', justifyContent: 'center', gap: 60 }}>
        <Logo size={tall ? 260 : 220} at={5} />
        <Caption name="Text" headline="Try it now" sub="" center />
        <Address />
      </AbsoluteFill>
    </LookProvider>
  );
}
function Address() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { tall } = useShape(), s = snap(frame, 18), down = pulse(frame, 58, 10);
  return (
    <div style={{ position: 'relative', height: 140, padding: '0 64px', borderRadius: 80, display: 'grid', placeItems: 'center', background: look.ink, color: look.bg, fontSize: tall ? 58 : 64, fontWeight: 700, letterSpacing: '-0.025em', opacity: Math.min(1, s * 1.5), scale: (0.8 + s * 0.2) * (1 - down * 0.05) }}>
      nikhbyte.github.io/LockLab
      <Cursor moves={[{ at: 30, x: tall ? 760 : 1100, y: 300 }, { at: 54, x: tall ? 600 : 640, y: 84 }]} clicks={[58]} />
    </div>
  );
}
