import { ChevronDown, ChevronUp, Copy, Eye, ListPlus, NotebookPen, Minus, Pencil, Play, Plus, Tally5, Trash2, Undo2, User, X, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TX_IDS } from '../../engine/types.ts';
import { breaksOneAtATime, ruleInWords } from '../../lib/compile.ts';
import { actionInWords, addAction, addPerson, addThing, moveAction, removeAction, removePerson, removeThing, setAction, setPerson, setThing, thingOptions } from '../../lib/editMine.ts';
import { LEVELS } from '../../lib/cast.ts';
import { LIMITS, problemsIn, type Action, type Each, type Mine, type Part, type Problem, type Rule, type Thing } from '../../lib/mine.ts';
import { scrollToId } from '../../lib/scrollTo.ts';
import { useVerdict } from '../../lib/useVerdict.ts';
import { useLabStore } from '../../store/useLabStore.ts';
import { usePlayground } from '../../store/usePlayground.ts';
import { ActionEditor } from './ActionEditor.tsx';
import { NumberField, Pick, TextField, ValueField } from './fields.tsx';
import { ThingIcon } from './ThingIcon.tsx';

const PARTS: { id: Part; name: string }[] = [
  { id: 'people', name: 'People' }, { id: 'data', name: 'Data' }, { id: 'steps', name: 'Steps' }, { id: 'rule', name: 'Rule' },
];
const KINDS: { id: Action['do']; name: string; icon: LucideIcon }[] = [
  { id: 'look', name: 'Look', icon: Eye }, { id: 'change', name: 'Take or add', icon: Plus },
  { id: 'set', name: 'Set', icon: Pencil }, { id: 'copy', name: 'Write down', icon: NotebookPen },
  { id: 'count', name: 'Count', icon: Tally5 }, { id: 'add', name: 'Add to list', icon: ListPlus },
];

type PartProps = { mine: Mine; change: (m: Mine) => void };

function People({ mine, change }: PartProps) {
  const copy = usePlayground((s) => s.copy);
  const remove = usePlayground((s) => s.remove);
  return (
    <div className="grid gap-4">
      <TextField label="Name of this scenario" value={mine.name} max={LIMITS.title} onChange={(name) => change({ ...mine, name })} />
      {mine.people.map((p, i) => (
        <div key={i} data-tx={TX_IDS[i]} className="flex items-end gap-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hue text-surface max-sm:size-11"><User className="size-5" aria-hidden="true" /></span>
          <TextField label={`Person ${i + 1}`} value={p.name} max={LIMITS.name} className="flex-1" onChange={(name) => change(setPerson(mine, i, { name }))} />
          {mine.people.length > 2 && (
            <button type="button" className="btn btn-icon btn-bare" aria-label={`Remove ${p.name || `person ${i + 1}`}`} title="Remove" onClick={() => change(removePerson(mine, i))}><X className="size-5" aria-hidden="true" /></button>
          )}
        </div>
      ))}
      {mine.people.length < LIMITS.people && (
        <button type="button" className="btn btn-bare justify-self-start" onClick={() => change(addPerson(mine))}><Plus className="size-5" aria-hidden="true" /> Add a person</button>
      )}
      <p className="text-sm text-muted">A person can also be a device, an app or a job that runs at night.</p>
      <div className="-mx-2 flex flex-wrap border-t border-line pt-2 text-muted">
        <button type="button" className="btn btn-bare" onClick={copy}><Copy className="size-4.5" aria-hidden="true" /> Duplicate</button>
        <button type="button" className="btn btn-bare" onClick={remove}><Trash2 className="size-4.5" aria-hidden="true" /> Delete</button>
      </div>
    </div>
  );
}

// What a list has in it before anybody starts.
function Entries({ thing, onChange }: { thing: Thing; onChange: (list: NonNullable<Thing['list']>) => void }) {
  const { each, entries } = thing.list!;
  const resize = (n: number) => onChange({ each, entries: Array.from({ length: n }, (_, i) => entries[i] ?? entries.at(-1) ?? (each === 'money' ? 500 : 1)) });
  return <>
    <Pick label="Each entry has" value={each} options={[{ id: 'nothing', name: 'Nothing else' }, { id: 'number', name: 'A number' }, { id: 'money', name: 'An amount in ₹' }] satisfies { id: Each; name: string }[]}
      onChange={(next) => onChange({ each: next, entries })} />
    <Pick label="Entries at the start" value={String(entries.length)} className="col-span-full" onChange={(n) => resize(Number(n))}
      options={Array.from({ length: LIMITS.entries + 1 }, (_, n) => ({ id: String(n), name: n === 0 ? 'None' : String(n) }))} />
    {each !== 'nothing' && entries.map((n, i) => (
      <ValueField key={i} label={`Entry ${i + 1}`} unit={each} value={n} onChange={(next) => onChange({ each, entries: entries.with(i, next) })} />
    ))}
  </>;
}

function Data({ mine, change }: PartProps) {
  return (
    <div className="grid gap-3">
      {mine.things.map((t, i) => (
          <fieldset key={t.id} className="grid grid-cols-2 gap-x-2 gap-y-3 rounded-xl border border-line p-3">
            <legend className="sr-only">{t.name || `Data ${i + 1}`}</legend>
            <div className="col-span-full flex items-end gap-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-edge bg-surface max-sm:size-11"><ThingIcon thing={t} className="size-5" /></span>
              <TextField label="Name" value={t.name} max={LIMITS.name} className="flex-1" onChange={(name) => change(setThing(mine, t.id, { name }))} />
              {mine.things.length > 1 && (
                <button type="button" className="btn btn-icon btn-bare" aria-label={`Remove ${t.name || `data ${i + 1}`}`} title="Remove" onClick={() => change(removeThing(mine, t.id))}><X className="size-5" aria-hidden="true" /></button>
              )}
            </div>
            <Pick label="Kind" value={t.unit} options={[{ id: 'number', name: 'A number' }, { id: 'money', name: 'Money' }, { id: 'yesno', name: 'Yes or no' }, { id: 'list', name: 'A list' }]}
              onChange={(unit) => change(setThing(mine, t.id, { unit }))} />
            {t.unit === 'list'
              ? <Entries thing={t} onChange={(list) => change(setThing(mine, t.id, { list }))} />
              : <ValueField label="Starts at" unit={t.unit} value={t.start} onChange={(start) => change(setThing(mine, t.id, { start }))} />}
          </fieldset>
      ))}
      {mine.things.length < LIMITS.things && (
        <button type="button" className="btn btn-bare justify-self-start" onClick={() => change(addThing(mine))}><Plus className="size-5" aria-hidden="true" /> Add data</button>
      )}
    </div>
  );
}

function Steps({ mine, change, person, setPerson: show, open, setOpen, problems }: PartProps & {
  person: number; setPerson: (n: number) => void; open: number | null; setOpen: (n: number | null) => void; problems: Problem[];
}) {
  const who = mine.people[person]!;
  const nameOf = (i: number) => mine.people[i]!.name.trim() || `Person ${i + 1}`;
  const hasList = mine.things.some((t) => t.unit === 'list'), hasPlain = mine.things.some((t) => t.unit !== 'list');
  const kinds = KINDS.filter((k) => (k.id === 'count' || k.id === 'add' ? hasList : hasPlain));

  // a step that opens may be longer than what's left of the panel
  const steps = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (open !== null) steps.current?.querySelector(`[data-step="${open}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, person]);

  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Whose steps" className="flex flex-wrap gap-1.5">
        {mine.people.map((_, i) => (
          <button key={i} type="button" data-tx={TX_IDS[i]} aria-pressed={i === person} onClick={() => { show(i); setOpen(null); }}
            className="min-h-10 min-w-0 rounded-lg border-2 border-line px-3 font-semibold text-tx aria-pressed:border-hue aria-pressed:bg-tint max-sm:min-h-11">
            {nameOf(i)}
          </button>
        ))}
      </div>

      <ol ref={steps} data-tx={TX_IDS[person]} aria-label={`What ${nameOf(person)} does`} className="grid gap-1.5">
        {who.actions.map((a, at) => {
          const { main, extra } = actionInWords(mine, a);
          const Icon = a.do === 'change' && a.by < 0 ? Minus : KINDS.find((k) => k.id === a.do)!.icon;
          const isOpen = open === at, wrong = problems.find((p) => p.person === person && p.action === at);
          return (
            <li key={at} data-step={at} className={`rounded-xl border bg-surface p-3 ${wrong ? 'border-bad' : isOpen ? 'border-hue' : 'border-line'}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : at)} className="flex w-full items-start gap-2.5 text-left max-sm:min-h-11">
                <Icon className="mt-0.5 size-5 shrink-0 text-tx" aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
                  <span className="block font-medium">{main}</span>
                  {extra && <span className="block text-sm text-muted">{extra}</span>}
                  {wrong && <span className="block text-sm font-medium text-bad">{wrong.text}</span>}
                </span>
                <ChevronDown className={`size-5 shrink-0 text-muted ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="mt-3 grid gap-3">
                  <ActionEditor mine={mine} person={person} at={at} action={a} onChange={(next) => change(setAction(mine, person, at, next))} />
                  <div className="-mb-1 -ml-2 flex">
                    <button type="button" className="btn btn-icon btn-bare" disabled={at === 0} aria-label="Move this step up" title="Move up" onClick={() => { change(moveAction(mine, person, at, -1)); setOpen(at - 1); }}><ChevronUp className="size-5" aria-hidden="true" /></button>
                    <button type="button" className="btn btn-icon btn-bare" disabled={at === who.actions.length - 1} aria-label="Move this step down" title="Move down" onClick={() => { change(moveAction(mine, person, at, 1)); setOpen(at + 1); }}><ChevronDown className="size-5" aria-hidden="true" /></button>
                    <button type="button" className="btn btn-bare ml-auto" onClick={() => { change(removeAction(mine, person, at)); setOpen(null); }}><Trash2 className="size-4.5" aria-hidden="true" /> Remove step</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {who.actions.length < LIMITS.actions ? (
        <div role="group" aria-label={`Add a step for ${nameOf(person)}`}>
          <p className="mb-1.5 text-sm text-muted">Add a step</p>
          <div className="grid grid-cols-2 gap-1.5">
            {kinds.map(({ id, name, icon: Icon }) => (
              <button key={id} type="button" className="btn btn-line justify-start" onClick={() => { change(addAction(mine, person, id)); setOpen(who.actions.length); }}><Icon className="size-4.5" aria-hidden="true" /> {name}</button>
            ))}
          </div>
        </div>
      ) : <p className="text-sm text-muted">That's the most steps one person can have.</p>}

      <Pick label={`In the end, ${nameOf(person)}`} value={who.ends} options={[{ id: 'finish', name: 'finishes, and it all counts' }, { id: 'give-up', name: 'gives up, and it is all undone' }]}
        onChange={(ends) => change(setPerson(mine, person, { ends }))} />
    </div>
  );
}

function RulePart({ mine, change }: PartProps) {
  const { rule, things } = mine;
  const ids = things.map((t) => t.id);
  const setRule = (next: Rule) => change({ ...mine, rule: next });
  const kinds: { kind: Rule['kind']; name: string; means: string; make: () => Rule }[] = [
    { kind: 'total', name: 'An amount or total', means: 'Like: seats left plus tickets sold is exactly 1.', make: () => ({ kind: 'total', things: [ids[0]!], is: 'least', value: 0 }) },
    { kind: 'same', name: 'Two things match', means: 'Like: the price shown is the price charged.', make: () => ({ kind: 'same', a: ids[0]!, b: ids[1] ?? ids[0]! }) },
    { kind: 'everyone', name: 'Everyone gets through', means: 'Nobody may be cancelled halfway.', make: () => ({ kind: 'everyone' }) },
  ];
  const picked = rule.kind === 'total' ? things.filter((t) => rule.things.includes(t.id)) : [];
  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="mb-2 text-sm text-muted">What must be true once everyone is done?</legend>
        <div className="grid gap-1.5">
          {kinds.map((k) => (
            <label key={k.kind} className="flex items-start gap-2.5 rounded-xl border border-line px-3 py-2 hover:border-edge has-checked:border-ink has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-ink">
              <input type="radio" name="rule" className="mt-1 accent-ink" checked={rule.kind === k.kind} onChange={() => setRule(k.make())} />
              <span className="leading-snug"><span className="block font-medium">{k.name}</span><span className="block text-sm text-muted">{k.means}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {rule.kind === 'total' && <>
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">Add up</legend>
          <div className="grid gap-1">
            {things.map((t, i) => (
              <label key={t.id} className="flex min-h-9 items-center gap-2.5 max-sm:min-h-11">
                <input type="checkbox" className="size-4.5 accent-ink" checked={rule.things.includes(t.id)}
                  onChange={() => setRule({ ...rule, things: ids.filter((id) => (id === t.id ? !rule.things.includes(id) : rule.things.includes(id))) })} />
                {t.name.trim() || `Data ${i + 1}`}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Pick label="Must be" value={rule.is} options={[{ id: 'exactly', name: 'exactly' }, { id: 'least', name: 'at least' }, { id: 'most', name: 'at most' }]} onChange={(is) => setRule({ ...rule, is })} />
          <NumberField label={picked.length > 0 && picked.every((t) => t.unit === 'money') ? 'This much (₹)' : 'This much'} value={rule.value} onChange={(value) => setRule({ ...rule, value })} />
        </div>
        {picked.some((t) => t.unit === 'yesno') && <p className="text-sm text-muted">Every Yes counts as 1.</p>}
        {picked.some((t) => t.unit === 'list') && <p className="text-sm text-muted">A list counts how many entries it has.</p>}
      </>}

      {rule.kind === 'same' && (
        <div className="grid grid-cols-2 gap-2">
          <Pick label="This" value={rule.a} options={thingOptions(things)} onChange={(a) => setRule({ ...rule, a })} />
          <Pick label="Equals this" value={rule.b} options={thingOptions(things)} onChange={(b) => setRule({ ...rule, b })} />
        </div>
      )}

      {!(rule.kind === 'total' && rule.things.length === 0) && <p className="rounded-xl bg-sunken px-3 py-2 font-medium">{ruleInWords(mine)}.</p>}
    </div>
  );
}

// The answer to "so, does it work?", updated with every change.
function Outcome({ problems, onGo, onUndo }: { problems: Problem[]; onGo: (p: Problem) => void; onUndo: () => void }) {
  const { scenario, steps, level, setSteps, play } = useLabStore();
  const setTab = usePlayground((s) => s.setTab);
  const undo = usePlayground((s) => s.undo);
  const canUndo = usePlayground((s) => s.earlier.length > 0);
  const undoButton = canUndo && (
    <button type="button" className="btn btn-bare ml-auto" onClick={() => { undo(); onUndo(); }}><Undo2 className="size-4.5" aria-hidden="true" /> Undo</button>
  );
  const verdict = useVerdict();
  const never = useMemo(() => problems.length === 0 && breaksOneAtATime(scenario), [problems, scenario]);
  const { bad, tried, example } = verdict.report;

  const watch = () => {
    if (example && steps === scenario.steps && bad > 0) setSteps(example);
    play();
    // small screens show the form and the picture in turn
    if (!matchMedia('(width >= 80rem)').matches) { setTab('fix'); requestAnimationFrame(() => scrollToId('picture')); }
  };

  if (problems.length > 0) {
    return (
      <div role="status">
        <p className="font-semibold">Still to do</p>
        <ul className="mt-1 grid gap-0.5">
          {problems.slice(0, 3).map((p) => <li key={p.text}><button type="button" className="link text-left font-normal" onClick={() => onGo(p)}>{p.text}</button></li>)}
        </ul>
        <div className="flex items-center">
          {problems.length > 3 && <p className="text-sm text-muted">And {problems.length - 3} more.</p>}
          {undoButton}
        </div>
      </div>
    );
  }
  const protection = LEVELS.find((l) => l.id === level)!.name.toLowerCase();
  return (
    <div role="status" className="grid gap-3">
      {never
        ? <p><span className="font-semibold text-bad">This breaks even when people go one at a time.</span> Check the steps, the starting numbers or the rule.</p>
        : bad > 0
          ? <p><span className="font-semibold text-bad">{bad.toLocaleString('en-IN')} of {tried.toLocaleString('en-IN')} timings go wrong</span> with {protection === 'none' ? 'no' : protection} protection.</p>
          : <p><span className="font-semibold text-good">Nothing goes wrong</span> in {tried.toLocaleString('en-IN')} timings with {protection === 'none' ? 'no' : protection} protection.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-line max-xl:bg-ink max-xl:text-bg" onClick={watch}><Play className="size-4.5" aria-hidden="true" /> {bad > 0 ? 'Watch it go wrong' : 'Play it'}</button>
        {bad > 0 && !never && <button type="button" className="btn btn-bare" onClick={() => { setTab('fix'); requestAnimationFrame(() => scrollToId('rail')); }}>Fix it</button>}
        {undoButton}
      </div>
    </div>
  );
}

export function MakePanel({ mine }: { mine: Mine }) {
  const change = usePlayground((s) => s.change);
  const [part, setPart] = useState<Part>('people');
  const [who, setWho] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const problems = useMemo(() => problemsIn(mine), [mine]);
  const person = Math.min(who, mine.people.length - 1);

  const go = (p: Problem) => { setPart(p.part); setWho(p.person ?? 0); setOpen(p.action ?? null); };

  return (
    <div data-editing className="flex flex-1 flex-col gap-4 xl:min-h-0">
      <div role="group" aria-label="What to change" className="grid grid-cols-4 border-b border-line">
        {PARTS.map((p) => {
          const wrong = problems.some((x) => x.part === p.id);
          return (
            <button key={p.id} type="button" aria-pressed={p.id === part} onClick={() => setPart(p.id)}
              className="-mb-px min-h-10 border-b-2 border-transparent font-medium text-muted hover:text-ink aria-pressed:border-ink aria-pressed:text-ink max-sm:min-h-11">
              {p.name}{wrong && <span className="ml-1 inline-block size-2 rounded-full bg-bad align-middle"><span className="sr-only">, something is missing</span></span>}
            </button>
          );
        })}
      </div>

      <div className="-mx-1 px-1 pb-1 xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
      {part === 'people' && <People mine={mine} change={change} />}
      {part === 'data' && <Data mine={mine} change={change} />}
      {part === 'steps' && <Steps mine={mine} change={change} person={person} setPerson={setWho} open={open} setOpen={setOpen} problems={problems} />}
      {part === 'rule' && <RulePart mine={mine} change={change} />}
      </div>

      <div className="border-t border-line pt-4"><Outcome problems={problems} onGo={go} onUndo={() => setOpen(null)} /></div>
    </div>
  );
}
