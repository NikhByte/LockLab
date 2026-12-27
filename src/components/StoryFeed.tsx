import { ANOMALIES } from '../lib/words.ts';
import { useLabStore, useNow } from '../store/useLabStore.ts';

export function StoryFeed() {
  const events = useNow().events;
  const goTo = useLabStore((s) => s.goTo);

  return (
    <section aria-labelledby="story-title">
      <h2 id="story-title" className="mb-2 text-lg font-semibold">Everything so far</h2>
      {events.length === 0 && <p className="text-sm text-muted">Nothing yet. Each step is listed here, and you can jump back to it.</p>}
      <ol>
        {events.map((e, i) => {
          const isLast = i === events.length - 1;
          return (
            <li key={i}>
              <button type="button" onClick={() => goTo(i + 1)} title="Go to this moment"
                className={`grid w-full grid-cols-[1.25rem_minmax(0,1fr)] gap-2 rounded-md px-1 py-1.5 text-left text-sm hover:bg-sunken ${isLast ? '' : 'text-muted'}`}>
                <span className="text-right font-mono text-xs leading-5">{i + 1}</span>
                <span className="wrap-anywhere">
                  {e.text}
                  {e.anomalies.map((a) => (
                    <span key={a} className="block font-medium text-bad">{ANOMALIES[a].name}: {ANOMALIES[a].means}</span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
