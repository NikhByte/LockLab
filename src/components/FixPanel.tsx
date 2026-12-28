import { Camera, EyeOff, Shield, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { DBS, type Level } from '../engine/types.ts';
import { DATABASES, LEVELS } from '../lib/cast.ts';
import { mineOf } from '../lib/compile.ts';
import { sameLanes } from '../lib/editSteps.ts';
import { scrollToId } from '../lib/scrollTo.ts';
import { smarterOf } from '../lib/smarter.ts';
import { useRememberFixed, useVerdict } from '../lib/useVerdict.ts';
import { useLabStore } from '../store/useLabStore.ts';

const ICONS: Record<Level, LucideIcon> = { READ_UNCOMMITTED: EyeOff, READ_COMMITTED: Shield, REPEATABLE_READ: Camera, SERIALIZABLE: ShieldCheck };
const count = (n: number) => n.toLocaleString('en-IN');
// four people can overlap in more ways than anyone wants to read digit by digit
const roughly = (n: number) => (n < 1_000_000 ? count(n) : `about ${n.toLocaleString('en', { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 0 })}`);

function Database() {
  const db = useLabStore((s) => s.db);
  const setDb = useLabStore((s) => s.setDb);
  return (
    <div role="group" aria-label="Database" className="flex gap-0.5 rounded-lg bg-sunken p-0.5">
      {DBS.map((id) => (
        <button key={id} type="button" aria-pressed={id === db} onClick={() => setDb(id)}
          className="min-h-7 rounded-md px-2.5 text-sm font-medium text-muted hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm max-lg:min-h-11">{DATABASES[id].name}</button>
      ))}
    </div>
  );
}

function Levels() {
  const level = useLabStore((s) => s.level);
  const { name, usual } = DATABASES[useLabStore((s) => s.db)];
  const setLevel = useLabStore((s) => s.setLevel);
  return (
    <fieldset aria-labelledby="protection">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 id="protection" className="font-semibold">Protection</h3>
        <Database />
      </div>
      <div className="grid gap-1.5 sm:max-xl:grid-cols-2">
        {LEVELS.map((l) => {
          const Icon = ICONS[l.id];
          return (
            <label key={l.id} className="relative flex items-start gap-3 rounded-xl border border-line px-3 py-2 hover:border-edge xl:py-1.5 has-checked:border-ink has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
              <input type="radio" name="level" checked={l.id === level} onChange={() => setLevel(l.id)} aria-label={l.name}
                className="absolute inset-0 cursor-pointer appearance-none rounded-xl outline-none" />
              <Icon className={`mt-0.5 size-5 shrink-0 ${l.id === level ? '' : 'text-muted'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{l.name}</span>
                  {l.id === usual && <span className="text-sm text-muted">Usual in {name}</span>}
                </span>
                <span className="block text-sm leading-snug text-muted">{l.means}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SmarterSteps() {
  const { scenario, steps, db, setSteps } = useLabStore();
  const smarter = useMemo(() => smarterOf(scenario, db), [scenario, db]);
  if (!smarter) return null;   // nothing to improve, or nothing that would help
  const isOn = sameLanes(steps, smarter.steps);
  return (
    <label className="relative flex items-start gap-3">
      <input type="checkbox" role="switch" checked={isOn} onChange={() => setSteps(isOn ? scenario.steps : smarter.steps)} className="peer switch mt-0.5" aria-label="Smarter steps" />
      <span className="min-w-0">
        <span className="block font-semibold">Smarter steps</span>
        <span className="block text-sm leading-snug text-muted">{smarter.text}</span>
      </span>
    </label>
  );
}

function EveryTiming() {
  const { level, db, setSteps, play } = useLabStore();
  const verdict = useVerdict();
  useRememberFixed(verdict, mineOf(useLabStore((s) => s.scenario)) === undefined);
  const { report, safe, sameJob, enough } = verdict;
  const share = (report.bad / report.tried) * 100;
  const note = DATABASES[db].notes[level];
  const lighter = LEVELS.find((l) => l.id === enough);

  return (
    <div role="status">
      <h3 className="font-semibold">In every possible timing</h3>
      <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {share > 0 && <span className="bg-bad" style={{ width: `${Math.max(share, 3)}%` }} />}
        <span className="flex-1 bg-good" />
      </div>
      <p className={`mt-2 text-lg leading-snug font-semibold ${report.bad > 0 ? 'text-bad' : 'text-good'}`}>
        {report.bad > 0 ? `${count(report.bad)} of ${count(report.tried)} go wrong` : `All ${count(report.tried)} go well`}
      </p>
      <p className="mt-0.5 text-sm leading-snug text-muted">
        {!sameJob && 'But the steps no longer do the same job as before. '}
        {report.bad === 0 && report.kickedOut > 0 && `In ${count(report.kickedOut)} of them someone gets cancelled and has to try again. `}
        {safe && lighter && (lighter.id === 'READ_UNCOMMITTED' ? 'It would even work with no protection. ' : `${lighter.name} protection would already be enough. `)}
        {report.tried < report.total && `Picked at random from ${roughly(report.total)}. `}
        {report.bad > 0 && 'The same steps can overlap in many ways. A real fix works in all of them.'}
      </p>
      {note && <p className="mt-0.5 text-sm leading-snug text-muted">{note}</p>}
      {report.example && (
        <button type="button" className="link mt-1 text-sm" onClick={() => { setSteps(report.example!); play(); scrollToId('top'); }}>Watch one go wrong</button>
      )}
    </div>
  );
}

export function FixPanel() {
  return (
    <>
      <Levels />
      <SmarterSteps />
      <div className="border-t border-line pt-4 xl:mt-auto"><EveryTiming /></div>
    </>
  );
}
