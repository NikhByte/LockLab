import { Pencil, User } from 'lucide-react';
import { scrollToId } from '../../lib/scrollTo.ts';
import { blank, templates, type Template } from '../../lib/templates.ts';
import { usePlayground } from '../../store/usePlayground.ts';
import { ThingIcon } from './ThingIcon.tsx';

function Person({ tx, name }: { tx: 'T1' | 'T2'; name: string }) {
  return (
    <span data-tx={tx} className="z-1 flex min-h-19 w-20 shrink-0 flex-col items-center gap-1.5 text-center text-sm leading-tight font-medium text-tx roomy:min-h-24 roomy:w-28 roomy:text-lg">
      <span className="grid size-10 place-items-center rounded-xl bg-hue text-surface roomy:size-14"><User className="size-5 roomy:size-7" /></span>
      {name}
    </span>
  );
}

// The scenario in miniature: two people, and the thing they both want.
function Sketch({ make }: Template) {
  const thing = make.things[0]!;
  return (
    <span aria-hidden="true" className="stage-dots flex flex-1 items-center justify-center rounded-t-xl border-b border-line bg-stage px-3 pt-6 pb-4 roomy:px-8">
      <span className="flex w-full max-w-md items-start roomy:max-w-xl">
      <Person tx="T1" name={make.people[0]!.name} />
      <span data-tx="T1" className="mt-5 -mr-7 -ml-5 h-0.5 flex-1 self-start bg-hue roomy:mt-7 roomy:-mr-9 roomy:-ml-7" />
      <span className="z-1 flex w-24 shrink-0 flex-col items-center gap-1.5 text-center text-sm leading-tight font-medium roomy:w-32 roomy:text-lg">
        <span className="grid size-10 place-items-center rounded-xl border-2 border-edge bg-surface roomy:size-14"><ThingIcon thing={thing} className="size-5 roomy:size-7" /></span>
        {thing.name}
      </span>
      <span data-tx="T2" className="mt-5 -mr-5 -ml-7 h-0.5 flex-1 self-start bg-hue roomy:mt-7 roomy:-mr-7 roomy:-ml-9" />
      <Person tx="T2" name={make.people[1]!.name} />
      </span>
    </span>
  );
}

const card = 'w-full rounded-xl border border-edge bg-surface text-left transition-transform hover:border-ink motion-safe:hover:-translate-y-0.5';

export function StartPicker() {
  const begin = usePlayground((s) => s.start);
  const start = (make: Template['make']) => { begin(make); requestAnimationFrame(() => scrollToId('top')); };
  return (
    <main id="main" tabIndex={-1} className="mt-6 xl:flex xl:flex-1 xl:flex-col">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Start a scenario</h1>
      <p className="mt-1 sm:text-lg">Pick the one closest to yours. You can change every name, number and step afterwards.</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:flex-1 xl:auto-rows-fr">
        {templates.map((t) => (
          <li key={t.id}>
            <button type="button" className={`${card} flex h-full flex-col`} onClick={() => start(t.make)}>
              <Sketch {...t} />
              <span className="block p-4 roomy:p-5">
                <span className="block text-lg leading-snug font-semibold roomy:text-2xl">{t.make.name}</span>
                <span className="mt-0.5 block text-muted roomy:text-lg">{t.about}</span>
              </span>
            </button>
          </li>
        ))}
        <li className="sm:max-lg:col-span-2">
          <button type="button" className={`${card} flex h-full flex-col`} onClick={() => start(blank)}>
            <span aria-hidden="true" className="flex flex-1 items-center justify-center p-4 max-lg:hidden">
              <span className="grid size-14 place-items-center rounded-xl border-2 border-dashed border-edge roomy:size-20"><Pencil className="size-6 roomy:size-9" /></span>
            </span>
            <span className="block p-4 roomy:p-5">
              <span className="block text-lg leading-snug font-semibold roomy:text-2xl">Start from nothing</span>
              <span className="mt-0.5 block text-muted roomy:text-lg">Two people, one piece of data, and no steps yet.</span>
            </span>
          </button>
        </li>
      </ul>
    </main>
  );
}
