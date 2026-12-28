import { CircleCheck, CircleX, Eye, Link2, ListPlus, Lock, LockKeyhole, NotebookPen, Pencil, Plus, ShieldCheck, Tally5, User, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useCurrentFrame } from 'remotion';
import { TX_IDS } from '../../../src/engine/types.ts';
import { castOf } from '../../../src/lib/cast.ts';
import { iconFor } from '../../../src/lib/compile.ts';
import { actionInWords } from '../../../src/lib/editMine.ts';
import type { Mine, Thing } from '../../../src/lib/mine.ts';
import { templates } from '../../../src/lib/templates.ts';
import { adminFixTimings, adminTimings, keyFilm, seat, wrongOf } from '../lib/films';
import { useLook } from '../look';
import { between, ease, pulse, steady, useSnap } from '../motion';
import { Caption, Scene, useShape } from '../parts/Scene';
import { Stage } from '../parts/Stage';
import { Card, Cursor, Share } from '../parts/Ui';

const seatMine: Mine = { id: 'seat', ...templates.find((t) => t.id === 'seat')!.make };

// ---- 12. Start ----

export function OwnCase() {
  return <Scene caption={<Caption name="Text" headline="Now test your own case" sub="Eight templates, or start from nothing." />}><OwnCasePicture /></Scene>;
}
function OwnCasePicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h } = useShape();
  const gap = 22, cw = (w - 2 * gap) / 3, ch = (h - 2 * gap) / 3, click = 66, picked = ease(frame, click + 2, 12);
  const cards = [...templates.map((t) => ({ name: t.make.name, Icon: iconFor(t.make.things[0]!), blank: false })), { name: 'Start from nothing', Icon: Pencil, blank: true }];
  return (
    <>
      {cards.map(({ name, Icon, blank }, i) => {
        const s = snap(frame, 5 + i * 2.5), column = i % 3, row = Math.floor(i / 3), it = i === 0;
        return (
          <div key={name} style={{
            position: 'absolute', left: column * (cw + gap), top: row * (ch + gap), width: cw, height: ch, borderRadius: 28, padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', zIndex: it ? 2 : 1,
            border: `4px ${blank ? 'dashed' : 'solid'} ${it && picked > 0 ? look.ink : blank ? look.edge : look.line}`, background: blank ? 'transparent' : look.surface,
            opacity: Math.min(1, s * 1.4) * (it ? 1 : 1 - picked * 0.55), translate: `${(1 - s) * (1 - column) * cw}px ${(1 - s) * (1 - row) * ch}px`, scale: it ? 1 + picked * 0.06 : 0.9 + s * 0.1,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', height: 96 }}>
              {!blank && <Avatar tx="T1" size={62} />}{!blank && <span style={{ flex: 1, height: 6, background: look.people.T1.hue }} />}
              <span style={{ display: 'grid', placeItems: 'center', width: 78, height: 78, borderRadius: 20, border: `4px ${blank ? 'dashed' : 'solid'} ${look.edge}` }}><Icon size={44} strokeWidth={2.1} /></span>
              {!blank && <span style={{ flex: 1, height: 6, background: look.people.T2.hue }} />}{!blank && <Avatar tx="T2" size={62} />}
            </div>
            <div style={{ fontSize: 38, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.025em' }}>{name}</div>
          </div>
        );
      })}
      <Cursor moves={[{ at: 34, x: w * 0.72, y: h * 0.7 }, { at: 60, x: cw * 0.62, y: ch * 0.6 }]} clicks={[click]} />
    </>
  );
}
function Avatar({ tx, size }: { tx: 'T1' | 'T2' | 'T3' | 'T4'; size: number }) {
  const look = useLook();
  return <span style={{ display: 'grid', placeItems: 'center', flexShrink: 0, width: size, height: size, borderRadius: size * 0.28, background: look.people[tx].hue, color: look.surface }}><User size={size * 0.6} strokeWidth={2.3} /></span>;
}

// ---- 13. People and data ----

const DATA: { thing: Thing; value: string; kind: string }[] = [
  { thing: { id: 'a', name: 'Seats left', unit: 'number', start: 1 }, value: '1', kind: 'A number' },
  { thing: { id: 'b', name: 'Wallet', unit: 'money', start: 1000 }, value: '₹1,000', kind: 'Money' },
  { thing: { id: 'c', name: 'Admin access', unit: 'yesno', start: 1 }, value: 'Yes', kind: 'Yes or no' },
  { thing: { id: 'd', name: 'Orders', unit: 'list', start: 0, list: { each: 'money', entries: [400, 1200] } }, value: '2 entries', kind: 'A list' },
];
export function PeopleAndData() {
  return <Scene caption={<Caption name="Text" headline="Add people and data" sub="Numbers, money, yes or no, lists." />}><PeopleAndDataPicture /></Scene>;
}
function PeopleAndDataPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const gap = 24, cw = (w - gap) / 2, ph = tall ? 150 : 132, top = tall ? 30 : 0, dataTop = top + 2 * ph + gap + (tall ? 70 : 54), dh = (h - top - dataTop - gap) / 2;
  return (
    <>
      {['Rahul', 'Priya', 'Zoya', 'Arjun'].map((name, i) => {
        const tx = TX_IDS[i]!, s = snap(frame, 8 + i * 9), person = look.people[tx];
        return (
          <div key={name} style={{ position: 'absolute', left: (i % 2) * (cw + gap), top: top + Math.floor(i / 2) * (ph + gap), width: cw, height: ph, borderRadius: 28, border: `4px solid ${person.hue}`, background: `color-mix(in oklab, ${person.hue} 13%, ${look.surface})`, display: 'flex', alignItems: 'center', gap: 24, padding: '0 28px', opacity: Math.min(1, s * 2), scale: 0.5 + s * 0.5 }}>
            <Avatar tx={tx} size={80} /><span style={{ fontSize: 50, fontWeight: 700, letterSpacing: '-0.025em' }}>{name}</span>
          </div>
        );
      })}
      {DATA.map(({ thing, value, kind }, i) => {
        const s = snap(frame, 46 + i * 11), Icon = iconFor(thing);
        return (
          <Card key={thing.id} style={{ position: 'absolute', left: (i % 2) * (cw + gap), top: dataTop + Math.floor(i / 2) * (dh + gap), width: cw, height: dh, border: `4px solid ${look.edge}`, padding: '24px 28px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', opacity: Math.min(1, s * 2), translate: `0px ${(1 - s) * 90}px` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 40, fontWeight: 700, letterSpacing: '-0.02em' }}><Icon size={46} color={look.muted} strokeWidth={2.1} />{thing.name}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}><span style={{ fontSize: 56, fontWeight: 750, letterSpacing: '-0.03em' }}>{value}</span><span style={{ fontSize: 31, color: look.muted }}>{kind}</span></div>
          </Card>
        );
      })}
    </>
  );
}

// ---- 14. Steps ----

const KINDS: [string, LucideIcon][] = [['Look', Eye], ['Take or add', Plus], ['Set', Pencil], ['Write down', NotebookPen], ['Count', Tally5], ['Add to list', ListPlus]];
const NOTCH = 'M0 30 Q0 0 30 0 H70 V0 Q70 18 88 18 H132 Q150 18 150 0 V0';

export function Blocks() {
  return <Scene caption={<Caption name="Text" headline="Build steps like blocks" sub="Look, take, set, write down, count, add." />}><BlocksPicture /></Scene>;
}
function BlocksPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, h, tall } = useShape();
  const person = look.people.T1, words = seatMine.people[0]!.actions.map((a) => actionInWords(seatMine, a).main);
  const chipH = 92, chipGap = 18, chipW = (w - 2 * chipGap) / 3, shelf = h - 2 * chipH - chipGap, blockW = w * 0.94;
  const blocks = [{ at: 14, kind: 0, h: 128, extra: { at: 84, icon: Lock, text: 'and lock it' } }, { at: 34, kind: 1, h: 210, extra: { at: 52, icon: undefined, text: 'only if there was at least 1' } }, { at: 66, kind: 1, h: 128 }];
  const headH = 104, full = headH + blocks.reduce((n, b) => n + b.h, 0), start = Math.max(0, (shelf - full) / 2 - (tall ? 10 : 6));
  let y = start + headH;
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: start, display: 'flex', alignItems: 'center', gap: 20, fontSize: 50, fontWeight: 700, letterSpacing: '-0.025em', opacity: ease(frame, 5, 10) }}><Avatar tx="T1" size={76} />Rahul</div>
      {blocks.map((b, i) => {
        const top = y; y += b.h;
        const t = ease(frame, b.at, 13), landed = snap(frame, b.at + 10), sx = (b.kind % 3) * (chipW + chipGap), sy = shelf + Math.floor(b.kind / 3) * (chipH + chipGap);
        if (frame < b.at) return null;
        const e = b.extra, es = e ? snap(frame, e.at) : 0;
        return (
          <div key={i} style={{ position: 'absolute', left: 0, top: 0, width: blockW, height: b.h, translate: `${(1 - t) * sx}px ${sy + (top - sy) * t}px`, scale: 0.55 + t * 0.45 - pulse(frame, b.at + 10, 8) * 0.02, transformOrigin: 'top left', zIndex: 5 - i }}>
            <svg width={blockW} height={b.h + 24} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
              <path d={`${NOTCH} H${blockW - 30} Q${blockW} 0 ${blockW} 30 V${b.h - 30} Q${blockW} ${b.h - 6} ${blockW - 30} ${b.h - 6} H150 Q150 ${b.h + 12} 132 ${b.h + 12} H88 Q70 ${b.h + 12} 70 ${b.h - 6} H30 Q0 ${b.h - 6} 0 ${b.h - 36} Z`} fill={person.hue} stroke={look.bg} strokeWidth={5} />
            </svg>
            <div style={{ position: 'relative', padding: '34px 36px 0', color: '#fff', fontSize: 46, fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center' }}>
              {words[i]}
              {e && i === 0 && <Slot s={es} style={{ marginLeft: 'auto' }}><Lock size={32} strokeWidth={2.6} />{e.text}</Slot>}
            </div>
            {e && i === 1 && <div style={{ position: 'relative', padding: '18px 36px 0', display: 'flex' }}><Slot s={es}>{e.text}</Slot></div>}
            <div style={{ position: 'absolute', inset: 0, borderRadius: 30, boxShadow: `0 0 0 ${pulse(frame, b.at + 9, 12) * 14}px color-mix(in oklab, ${person.hue} 30%, transparent)`, opacity: landed > 0 ? 1 : 0 }} />
          </div>
        );
      })}
      {KINDS.map(([name, Icon], i) => {
        const down = Math.max(0, ...blocks.filter((b) => b.kind === i).map((b) => pulse(frame, b.at - 2, 10))), s = snap(frame, 4 + i * 2);
        return <div key={name} style={{ position: 'absolute', left: (i % 3) * (chipW + chipGap), top: shelf + Math.floor(i / 3) * (chipH + chipGap), width: chipW, height: chipH, borderRadius: 22, border: `3px solid ${look.edge}`, background: look.surface, display: 'flex', alignItems: 'center', gap: 16, padding: '0 24px', fontSize: 36, fontWeight: 650, whiteSpace: 'nowrap', opacity: Math.min(1, s * 1.5), scale: 1 - down * 0.08 }}><Icon size={40} color={person.text} strokeWidth={2.3} />{name}</div>;
      })}
    </>
  );
}
function Slot({ s, style, children }: { s: number; style?: CSSProperties; children: ReactNode }) {
  const look = useLook();
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, height: 66, padding: '0 24px', borderRadius: 18, background: '#fff', color: look.people.T1.text, fontSize: 35, fontWeight: 650, letterSpacing: '-0.01em', opacity: Math.min(1, s * 2), scale: 0.5 + s * 0.5, translate: `${(1 - s) * 120}px 0px`, ...style }}>{children}</span>;
}

// ---- 15. The rule ----

const RULES: [string, string][] = [['An amount or total', 'Seats left + Tickets sold is 1'], ['Two things match', 'Price shown is the price charged'], ['Everyone gets through', 'Nobody is cancelled halfway']];

export function Rule() {
  return <Scene caption={<Caption name="Text" headline="Set one rule" sub="LockLab tells you when it breaks." />}><RulePicture /></Scene>;
}
function RulePicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { h, tall } = useShape();
  const breakAt = 66, broken = frame >= breakAt, cast = castOf(seat), shake = pulse(frame, breakAt, 16) * Math.sin(frame * 2.2) * 9, rowH = tall ? 156 : 138, gap = 20;
  const chosen = ease(frame, 30, 10), barTop = 3 * rowH + 2 * gap + (tall ? 90 : 64);
  return (
    <>
      {RULES.map(([name, like], i) => {
        const s = snap(frame, 6 + i * 5), on = i === 0 ? chosen : 0;
        return (
          <div key={name} style={{ position: 'absolute', left: 0, right: 0, top: i * (rowH + gap), height: rowH, display: 'flex', alignItems: 'center', gap: 28, padding: '0 34px', borderRadius: 26, border: `4px solid ${on > 0.5 ? look.ink : look.line}`, background: on > 0.5 ? look.surface : look.stage, opacity: Math.min(1, s * 1.5), translate: `${(1 - s) * 70}px 0px` }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 46, height: 46, borderRadius: 40, border: `5px solid ${on > 0.5 ? look.ink : look.edge}` }}><span style={{ width: 22, height: 22, borderRadius: 20, background: look.ink, scale: on }} /></span>
            <div><div style={{ fontSize: 45, fontWeight: 700, letterSpacing: '-0.02em' }}>{name}</div><div style={{ marginTop: 2, fontSize: 33, color: look.muted, whiteSpace: 'nowrap' }}>{like}</div></div>
          </div>
        );
      })}
      <div style={{ position: 'absolute', left: 0, right: 0, top: barTop, height: h - barTop - (tall ? 60 : 0), borderRadius: 34, padding: '0 44px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, border: `4px solid ${broken ? look.bad : look.line}`, background: broken ? look.bad : look.surface, color: broken ? '#fff' : look.ink, opacity: ease(frame, 38, 10), translate: `${shake}px ${(1 - ease(frame, 38, 12)) * 50}px` }}>
        <div style={{ fontSize: tall ? 40 : 42, fontWeight: 650, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{cast.goal}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 108, fontWeight: 750, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{cast.now(broken ? { seats_left: 0, tickets_sold: 2 } : { seats_left: 1, tickets_sold: 0 })}</span>
          {broken && <span style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 40, fontWeight: 650, scale: 0.6 + snap(frame, breakAt) * 0.4 }}><CircleX size={48} strokeWidth={2.4} />{tall ? 'Broken' : cast.broken}</span>}
        </div>
      </div>
    </>
  );
}

// ---- 16. The fix ----

const IDEAS: [string, LucideIcon][] = [['Check and change in one go', Link2], ['Lock what you look at', Lock], ['Lock everything first', LockKeyhole]];

export function FindsTheFix() {
  return <Scene caption={<Caption name="Text" headline="It finds the fix itself" sub="Then checks it, timing by timing." />}><FindsTheFixPicture /></Scene>;
}
function FindsTheFixPicture() {
  const frame = useCurrentFrame(), look = useLook(), snap = useSnap(), { w, tall } = useShape();
  const rowH = tall ? 172 : 154, gap = 22, tests = [18, 40, 62], length = 18, done = tests[2]! + length;
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: 0, height: 70, display: 'flex', alignItems: 'center', gap: 16, fontSize: 40, fontWeight: 650, color: look.muted, opacity: ease(frame, 6, 10) }}><ShieldCheck size={46} strokeWidth={2.1} />The last admin</div>
      {IDEAS.map(([name, Icon], i) => {
        const s = snap(frame, 6 + i * 4), run = steady(frame, tests[i]!, length), over = run >= 1, good = i === 2, mark = snap(frame, tests[i]! + length), tone = good ? look.good : look.bad;
        return (
          <div key={name} style={{ position: 'absolute', left: 0, right: 0, top: 90 + i * (rowH + gap), height: rowH, borderRadius: 28, overflow: 'hidden', border: `4px solid ${over ? tone : run > 0 ? look.ink : look.line}`, background: look.surface, opacity: Math.min(1, s * 1.5) * (over && !good ? 0.72 : 1), translate: `0px ${(1 - s) * 50}px` }}>
            <div style={{ position: 'absolute', left: 0, bottom: 0, height: 14, width: `${run * w}px`, background: over ? tone : look.ink }} />
            <div style={{ height: rowH - 14, display: 'flex', alignItems: 'center', gap: 26, padding: '0 36px', fontSize: 46, fontWeight: 700, letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>
              <Icon size={52} strokeWidth={2.1} color={look.muted} />{name}
              {over && <span style={{ marginLeft: 'auto', display: 'flex', color: tone, scale: 0.4 + mark * 0.6 }}>{good ? <CircleCheck size={68} strokeWidth={2.3} /> : <CircleX size={68} strokeWidth={2.3} />}</span>}
            </div>
          </div>
        );
      })}
      <Share wrong={between(frame, done, 14, adminTimings.filter(Boolean).length / adminTimings.length, 0)} text={wrongOf(frame < done ? adminTimings : adminFixTimings)} style={{ position: 'absolute', left: 0, right: 0, bottom: tall ? 90 : 20, opacity: ease(frame, 12, 12) }} />
    </>
  );
}

// ---- 17. Lists ----

export function Lists() {
  return <Scene caption={<Caption name="Text" headline="Count lists safely" sub="Take the key before you count." />}><ListsPicture /></Scene>;
}
function ListsPicture() {
  const { w, h } = useShape();
  return <Stage film={keyFilm} beats={[{ at: 0, moment: 2 }, { at: 11, moment: 3 }, { at: 26, moment: 4 }, { at: 41, moment: 6 }, { at: 56, moment: 7 }, { at: 71, moment: 8 }, { at: 86, moment: 9 }, { at: 103, moment: 11 }]} w={w} h={h} />;
}
