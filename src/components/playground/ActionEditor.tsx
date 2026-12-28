import { checkedBefore, freshAction, seenBefore, thingOptions } from '../../lib/editMine.ts';
import type { Action, Mine, Unit, When } from '../../lib/mine.ts';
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

function Lock({ on, name, means, onChange }: { on: boolean; name: string; means: string; onChange: () => void }) {
  return (
    <label className="col-span-full flex items-start gap-3">
      <input type="checkbox" role="switch" className="switch mt-0.5" checked={on} onChange={onChange} aria-label={name} />
      <span className="leading-snug"><span className="block font-medium">{name}</span><span className="block text-sm text-muted">{means}</span></span>
    </label>
  );
}

function Condition({ mine, person, at, action, onChange }: Props & { action: Exclude<Action, { do: 'look' | 'count' }> }) {
  const who = mine.people[person]!, thing = (id: string) => mine.things.find((t) => t.id === id)!;
  const { when, ...plain } = action;
  const seen = new Set([...seenBefore(who, at), ...(when?.kind === 'saw' ? [when.thing] : [])]);
  const checked = new Set([...checkedBefore(who, at), ...(when?.kind === 'worked' ? [when.thing] : [])]);
  if (seen.size + checked.size === 0) return null;

  const name = (id: string) => thing(id).name.trim() || 'it';
  const options = [
    { id: 'always', name: 'Always' },
    ...[...seen].flatMap((id) => {
      const [low, high] = thing(id).unit === 'yesno' ? ['was Yes', 'was No'] : thing(id).unit === 'list' ? ['had at least…', 'had at most…'] : ['was at least…', 'was at most…'];
      return [{ id: `least ${id}`, name: `Only if ${name(id)} ${low}` }, { id: `most ${id}`, name: `Only if ${name(id)} ${high}` }];
    }),
    ...[...checked].map((id) => ({ id: `worked ${id}`, name: `Only if there was enough ${name(id)}` })),
  ];
  const pick = (value: string) => {
    const [kind, id] = value.split(' ');
    const enough = action.do === 'change' && action.by < 0 && ['number', 'money'].includes(thing(id ?? '')?.unit ?? '') ? -action.by : 1;
    const next: When | undefined = kind === 'least' ? { kind: 'saw', thing: id!, atLeast: enough }
      : kind === 'most' ? { kind: 'saw', thing: id!, atMost: 0 } : kind === 'worked' ? { kind: 'worked', thing: id! } : undefined;
    onChange((next ? { ...plain, when: next } : plain) as Action);
  };
  const needsNumber = when?.kind === 'saw' && thing(when.thing).unit !== 'yesno';
  const now = !when ? 'always' : when.kind === 'worked' ? `worked ${when.thing}` : `${when.atMost === undefined ? 'least' : 'most'} ${when.thing}`;
  return (
    <>
      <Pick label="When" value={now} options={options} onChange={pick} className="col-span-full" />
      {needsNumber && (
        <ValueField label={when.atMost === undefined ? 'At least' : 'At most'} unit={thing(when.thing).unit} value={when.atMost ?? when.atLeast} className="col-span-full"
          onChange={(n) => onChange({ ...action, when: when.atMost === undefined ? { kind: 'saw', thing: when.thing, atLeast: n } : { kind: 'saw', thing: when.thing, atMost: n } })} />
      )}
    </>
  );
}

// One step, spelled out. Every change shows in the picture right away, so there is nothing to save.
export function ActionEditor({ mine, person, at, action, onChange }: Props) {
  const all = thingOptions(mine.things);
  const { unit, list } = mine.things.find((t) => t.id === action.thing)!;
  // what this step can't use stays visible but off, and never hides what is picked right now
  const only = (...units: Unit[]) => all.map((t, i) => ({ ...t, off: !units.includes(mine.things[i]!.unit) && t.id !== action.thing }));
  const things = only('number', 'money', 'yesno'), countable = only('number', 'money'), lists = only('list');
  const noList = !mine.things.some((t) => t.unit === 'list'), onlyLists = mine.things.every((t) => t.unit === 'list');
  const each: Unit = list && list.each !== 'nothing' ? list.each : 'number';
  const seen = seenBefore(mine.people[person]!, at);

  return (
    <div className="grid grid-cols-6 gap-x-2 gap-y-3 border-t border-hue/35 pt-3">
      <Pick label="What" value={action.do} className="col-span-full" onChange={(kind) => onChange(freshAction(mine, person, kind, at))}
        options={[
          ...([['look', 'Look at something'], ['change', 'Take or add an amount'], ['set', 'Set to a value'], ['copy', 'Write down what was seen']] as const).map(([id, name]) => ({ id, name, off: onlyLists && action.do !== id })),
          ...([['count', 'Count a list'], ['add', 'Add to a list']] as const).map(([id, name]) => ({ id, name, off: noList && action.do !== id })),
        ]} />

      {action.do === 'look' && <>
        <Pick label="At" value={action.thing} options={things} onChange={(thing) => onChange({ ...action, thing })} className="col-span-full" />
        <Lock on={action.lock} name="Lock it until the end" means="Nobody else can change it in the meantime." onChange={() => onChange({ ...action, lock: !action.lock })} />
      </>}

      {action.do === 'count' && <>
        <Pick label="Which list" value={action.thing} options={lists} onChange={(thing) => onChange({ do: 'count', thing, lock: action.lock })} className="col-span-full" />
        {list && list.each !== 'nothing' && (
          <label className="col-span-full flex items-center gap-3">
            <input type="checkbox" role="switch" className="switch" checked={action.atLeast !== undefined} aria-label="Only count the big ones"
              onChange={() => { const { atLeast, ...rest } = action; onChange(atLeast === undefined ? { ...rest, atLeast: Math.max(1, ...list.entries) } : rest); }} />
            <span className="font-medium">Only count the big ones</span>
          </label>
        )}
        {action.atLeast !== undefined && <ValueField label="This much or more" unit={each} value={action.atLeast} onChange={(atLeast) => onChange({ ...action, atLeast })} className="col-span-full" />}
        <Lock on={action.lock} name="Take the key to the list first" means="There is only one key. Anyone else who needs it waits until this person is done." onChange={() => onChange({ ...action, lock: !action.lock })} />
      </>}

      {action.do === 'add' && <>
        <Pick label="To which list" value={action.thing} options={lists} onChange={(thing) => onChange({ ...action, thing })} className={list && list.each !== 'nothing' ? 'col-span-4' : 'col-span-full'} />
        {list && list.each !== 'nothing' && <ValueField label="An entry of" unit={each} value={action.value} onChange={(value) => onChange({ ...action, value })} className="col-span-2" />}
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
        <Pick label="Write what was seen of" value={action.from} options={all.map((t) => ({ ...t, off: !seen.includes(t.id) && t.id !== action.from }))} onChange={(from) => onChange({ ...action, from })} className="col-span-3" />
        <Pick label="Into" value={action.thing} options={things} onChange={(thing) => onChange({ ...action, thing })} className="col-span-3" />
      </>}

      {action.do !== 'look' && action.do !== 'count' && <Condition mine={mine} person={person} at={at} action={action} onChange={onChange} />}
    </div>
  );
}
