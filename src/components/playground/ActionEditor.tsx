import { checkedBefore, freshAction, seenBefore, thingOptions } from '../../lib/editMine.ts';
import type { Action, Mine, When } from '../../lib/mine.ts';
import { NumberField, Pick, ValueField } from './fields.tsx';

type Props = { mine: Mine; person: number; at: number; action: Action; onChange: (a: Action) => void };

const radio = 'relative flex items-start gap-2.5 rounded-lg border border-line px-3 py-2 has-checked:border-ink has-checked:bg-surface has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-ink';

function How({ action, canUseSeen, onChange }: { action: Extract<Action, { do: 'change' }>; canUseSeen: boolean; onChange: (a: Action) => void }) {
  const choices = [
    { how: 'seen' as const, name: 'Using the number seen earlier', means: canUseSeen || action.how === 'seen' ? 'That number may be old by now.' : 'Look at it first to use this.', off: !canUseSeen && action.how !== 'seen' },
    { how: 'direct' as const, name: 'In one go', means: 'Works on the newest number, with no gap.', off: false },
  ];
  return (
    <fieldset className="col-span-full">
      <legend className="mb-1 text-sm text-muted">How</legend>
      <div className="grid gap-1.5">
        {choices.map((c) => (
          <label key={c.how} className={radio}>
            <input type="radio" name="how" checked={action.how === c.how} disabled={c.off} className="mt-1 accent-ink"
              onChange={() => { const { atLeast: _, ...rest } = action; onChange({ ...rest, how: c.how }); }} />
            <span className="leading-snug"><span className="block font-medium">{c.name}</span><span className="block text-sm text-muted">{c.means}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Condition({ mine, person, at, action, onChange }: Props & { action: Exclude<Action, { do: 'look' }> }) {
  const who = mine.people[person]!, thing = (id: string) => mine.things.find((t) => t.id === id)!;
  const { when, ...plain } = action;
  const seen = new Set([...seenBefore(who, at), ...(when?.kind === 'saw' ? [when.thing] : [])]);
  const checked = new Set([...checkedBefore(who, at), ...(when?.kind === 'worked' ? [when.thing] : [])]);
  if (seen.size + checked.size === 0) return null;

  const name = (id: string) => thing(id).name.trim() || 'it';
  const options = [
    { id: 'always', name: 'Always' },
    ...[...seen].map((id) => ({ id: `saw ${id}`, name: thing(id).unit === 'yesno' ? `Only if ${name(id)} was Yes` : `Only if ${name(id)} was at least…` })),
    ...[...checked].map((id) => ({ id: `worked ${id}`, name: `Only if there was enough ${name(id)}` })),
  ];
  const pick = (value: string) => {
    const [kind, id] = value.split(' ');
    const enough = action.do === 'change' && action.by < 0 && thing(id ?? '')?.unit !== 'yesno' ? -action.by : 1;
    const next: When | undefined = kind === 'saw' ? { kind: 'saw', thing: id!, atLeast: enough } : kind === 'worked' ? { kind: 'worked', thing: id! } : undefined;
    onChange((next ? { ...plain, when: next } : plain) as Action);
  };
  const needsNumber = when?.kind === 'saw' && thing(when.thing).unit !== 'yesno';
  return (
    <>
      <Pick label="When" value={when ? `${when.kind} ${when.thing}` : 'always'} options={options} onChange={pick} className="col-span-full" />
      {needsNumber && (
        <ValueField label="At least" unit={thing(when.thing).unit} value={when.atLeast} className="col-span-full"
          onChange={(atLeast) => onChange({ ...action, when: { ...when, atLeast } })} />
      )}
    </>
  );
}

// One step, spelled out. Every change shows in the picture right away, so there is nothing to save.
export function ActionEditor({ mine, person, at, action, onChange }: Props) {
  const things = thingOptions(mine.things);
  const countable = thingOptions(mine.things).map((t, i) => ({ ...t, off: mine.things[i]!.unit === 'yesno' }));
  const unit = mine.things.find((t) => t.id === action.thing)!.unit;
  const seen = seenBefore(mine.people[person]!, at);

  return (
    <div className="grid grid-cols-6 gap-x-2 gap-y-3 border-t border-hue/35 pt-3">
      <Pick label="What" value={action.do} className="col-span-full" onChange={(kind) => onChange(freshAction(mine, person, kind, at))}
        options={[{ id: 'look', name: 'Look at something' }, { id: 'change', name: 'Take or add an amount' }, { id: 'set', name: 'Set to a value' }, { id: 'copy', name: 'Write down what was seen' }]} />

      {action.do === 'look' && <>
        <Pick label="At" value={action.thing} options={things} onChange={(thing) => onChange({ ...action, thing })} className="col-span-full" />
        <label className="col-span-full flex items-start gap-3">
          <input type="checkbox" role="switch" className="switch mt-0.5" checked={action.lock} onChange={() => onChange({ ...action, lock: !action.lock })} aria-label="Lock it until the end" />
          <span className="leading-snug"><span className="block font-medium">Lock it until the end</span><span className="block text-sm text-muted">Nobody else can change it in the meantime.</span></span>
        </label>
      </>}

      {action.do === 'change' && <>
        <Pick label="Do" value={action.by < 0 ? 'take' : 'add'} options={[{ id: 'take', name: 'Take' }, { id: 'add', name: 'Add' }]} className="col-span-2"
          onChange={(v) => onChange({ ...action, by: v === 'take' ? -Math.abs(action.by) : Math.abs(action.by) })} />
        <NumberField label={unit === 'money' ? 'Amount (₹)' : 'Amount'} min={1} value={Math.abs(action.by)} className="col-span-4"
          onChange={(n) => onChange({ ...action, by: action.by < 0 ? -n : n })} />
        <Pick label={action.by < 0 ? 'From' : 'To'} value={action.thing} options={countable} className="col-span-full"
          onChange={(thing) => onChange({ ...action, thing, how: seen.includes(thing) ? action.how : 'direct' })} />
        <How action={action} canUseSeen={seen.includes(action.thing)} onChange={onChange} />
        {action.how === 'direct' && (
          <label className="col-span-full flex items-center gap-3">
            <input type="checkbox" role="switch" className="switch" checked={action.atLeast !== undefined} aria-label="Only if there is enough"
              onChange={() => { const { atLeast, ...rest } = action; onChange(atLeast === undefined ? { ...rest, atLeast: Math.max(1, -action.by) } : rest); }} />
            <span className="font-medium">Only if there is enough</span>
          </label>
        )}
        {action.how === 'direct' && action.atLeast !== undefined && (
          <ValueField label="At least" unit={unit} value={action.atLeast} onChange={(atLeast) => onChange({ ...action, atLeast })} className="col-span-full" />
        )}
      </>}

      {action.do === 'set' && <>
        <Pick label="Set" value={action.thing} options={things} className="col-span-4"
          onChange={(thing) => onChange({ ...action, thing, to: mine.things.find((t) => t.id === thing)!.unit === 'yesno' ? Math.min(1, action.to) : action.to })} />
        <ValueField label="To" unit={unit} value={action.to} onChange={(to) => onChange({ ...action, to })} className="col-span-2" />
      </>}

      {action.do === 'copy' && <>
        <Pick label="Write what was seen of" value={action.from} options={things.map((t) => ({ ...t, off: !seen.includes(t.id) && t.id !== action.from }))} onChange={(from) => onChange({ ...action, from })} className="col-span-3" />
        <Pick label="Into" value={action.thing} options={things} onChange={(thing) => onChange({ ...action, thing })} className="col-span-3" />
      </>}

      {action.do !== 'look' && <Condition mine={mine} person={person} at={at} action={action} onChange={onChange} />}
    </div>
  );
}
