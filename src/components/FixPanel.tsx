import { useState } from 'react';
import { judgeLevel, judgeRewrite, rewrites, type Verdict } from '../engine/challenges.ts';
import { tryOrders, type OrderReport } from '../engine/orders.ts';
import type { EngineState } from '../engine/types.ts';
import { sameLanes } from '../lib/editSteps.ts';
import { LEVELS } from '../lib/words.ts';
import { useLabStore } from '../store/useLabStore.ts';

type Goal = 'level' | 'steps';
type Result = { film: EngineState[]; report: OrderReport; goal: Goal | null; verdict: Verdict | null };

const count = (n: number) => n.toLocaleString('en');

function ReportText({ report }: { report: OrderReport }) {
  const pool = report.tried < report.total
    ? `${count(report.tried)} orders picked at random out of ${count(report.total)}`
    : `${count(report.total)} possible ${report.total === 1 ? 'order' : 'orders'}`;
  return (
    <p>
      {report.broken === 0 ? `The rule held in all ${pool}.` : `The rule broke in ${count(report.broken)} of ${pool}.`}
      {report.kickedOut > 0 && ` Someone got rolled back in ${count(report.kickedOut)}.`}
      {report.stuck > 0 && ` Everyone got stuck in ${count(report.stuck)}.`}
    </p>
  );
}

function GoalCard({ title, text, solved, children }: { title: string; text: string; solved: boolean; children?: React.ReactNode }) {
  return (
    <li className={`rounded-xl border bg-surface px-4 py-3 ${solved ? 'border-good' : 'border-line'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-medium">{title}</h4>
        {solved && <span className="text-sm font-medium text-good">Solved</span>}
      </div>
      <p className="mt-0.5 text-sm text-muted">{text}</p>
      {children}
    </li>
  );
}

export function FixPanel() {
  const { scenario, steps, level, history, solved, load, setSteps, markSolved } = useLabStore();
  const [result, setResult] = useState<Result | null>(null);
  const fresh = result?.film === history ? result : null;   // any change makes the old answer stale

  const rewrite = rewrites[scenario.id]!;
  const hasLevelGoal = scenario.bug !== 'DEADLOCK';   // no level prevents deadlocks
  const levelName = LEVELS.find((l) => l.id === rewrite.level)!.name;

  const check = () => {
    const report = tryOrders(scenario, steps, level);
    const goal: Goal | null = !sameLanes(scenario.steps, steps) ? 'steps' : hasLevelGoal ? 'level' : null;
    const verdict = goal === 'steps' ? judgeRewrite(scenario, steps, level, report)
      : goal === 'level' ? judgeLevel(scenario, level, report) : null;
    if (goal && verdict?.won) markSolved(`${scenario.id}:${goal}`);
    setResult({ film: history, report, goal, verdict });
  };

  return (
    <section id="fix" aria-labelledby="fix-title" className="scroll-mt-4">
      <h3 id="fix-title" className="text-lg font-semibold tracking-tight">Can you fix it?</h3>
      <p className="mt-1 max-w-prose text-sm text-muted">
        One good run proves nothing, because these bugs only show up in some orders. A real fix holds in all of them.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={check} className="h-10 rounded-lg bg-ink px-4 font-medium text-bg hover:opacity-90">Try every order</button>
        <div role="status" className="min-w-0 flex-1 basis-72 text-sm">
          {fresh && <>
            <ReportText report={fresh.report} />
            {fresh.verdict && <p className={`font-medium ${fresh.verdict.won ? 'text-good' : ''}`}>{fresh.verdict.text}</p>}
            {fresh.report.example && (
              <button type="button" className="underline underline-offset-2" onClick={() => setSteps(fresh.report.example!)}>Show me an order that breaks it</button>
            )}
          </>}
        </div>
      </div>

      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {hasLevelGoal && (
          <GoalCard title="Change only the level" solved={solved.includes(`${scenario.id}:level`)}
            text="Leave the steps alone. Find the weakest level where the rule holds in every order." />
        )}
        <GoalCard title="Change only the steps" solved={solved.includes(`${scenario.id}:steps`)}
          text={`Stay at ${levelName}. The rule must hold, nobody gets rolled back, and every transaction still does its job.`}>
          <details className="mt-2 text-sm">
            <summary className="font-medium">Give me a hint</summary>
            <p className="mt-1">{rewrite.hint}</p>
            <button type="button" className="mt-1 underline underline-offset-2" onClick={() => load(scenario.id, rewrite.level, rewrite.solution)}>
              Show me one answer
            </button>
          </details>
        </GoalCard>
      </ul>
    </section>
  );
}
