import { useDeferredValue, useEffect, useMemo } from 'react';
import { judge, type Verdict } from '../engine/challenges.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { Db, Step } from '../engine/types.ts';
import { useLabStore } from '../store/useLabStore.ts';

// Several parts of the screen ask the same question, so remember the last few answers.
const answers = new WeakMap<Step[], Map<string, Verdict>>();

function verdictFor(scenario: Scenario, steps: Step[], level: Parameters<typeof judge>[2], db: Db): Verdict {
  const known = answers.get(steps) ?? new Map<string, Verdict>();
  answers.set(steps, known);
  const key = `${scenario.id} ${level} ${db}`;
  const verdict = known.get(key) ?? judge(scenario, steps, level, db);
  known.set(key, verdict);
  return verdict;
}

// Runs every possible order, which can take a moment, so the screen updates first.
export function useVerdict(): Verdict {
  const scenario = useLabStore((s) => s.scenario);
  const steps = useDeferredValue(useLabStore((s) => s.steps));
  const level = useDeferredValue(useLabStore((s) => s.level));
  const db = useDeferredValue(useLabStore((s) => s.db));
  const owner = useDeferredValue(scenario);
  return useMemo(() => verdictFor(owner, steps, level, db), [owner, steps, level, db]);
}

// Only for the stories. What somebody made keeps changing, so a tick there would soon be wrong.
export function useRememberFixed(verdict: Verdict, isStory: boolean): void {
  const id = useLabStore((s) => s.scenario.id);
  const markSolved = useLabStore((s) => s.markSolved);
  useEffect(() => { if (isStory && verdict.safe) markSolved(id); }, [verdict, isStory, id, markSolved]);
}
