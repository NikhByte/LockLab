import { useState } from 'react';
import { judgeLevel, judgeRewrite, rewrites, type Verdict } from '../engine/challenges.ts';
import { tryOrders, type OrderReport } from '../engine/orders.ts';
import type { EngineState, Step } from '../engine/types.ts';
import { sameLanes } from '../lib/editSteps.ts';
import { LEVELS } from '../lib/words.ts';
import { showView } from '../lib/showView.ts';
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
        <h3 className="font-medium">{title}</h3>
        {solved && <span className="text-sm font-medium text-good">Solved</span>}
      </div>
      <p className="mt-0.5">{text}</p>
      {children}
    </li>
  );
}

export function FixPanel() {
  const { scenario, steps, level, history, solved, setLevel, setSteps, togglePlay, markSolved } = useLabStore();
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

  const watch = (order: Step[]) => {
    setSteps(order);
    showView('steps');
    togglePlay();
  };
  const showAnswer = () => {
    setLevel(rewrite.level);
    setSteps(rewrite.solution);
    showView('steps');
  };

  return (
    <section aria-labelledby="fix-title">
      <h2 id="fix-title" className="text-lg font-semibold">Fix the bug</h2>
      <p className="mt-1 max-w-prose">
        One good run proves nothing, because these bugs only show up in some orders. A real fix holds in all of them.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={check} className="btn btn-line">Try every order</button>
        <div role="status" className="min-w-0 flex-1 basis-72">
          {fresh && <>
            <ReportText report={fresh.report} />
            {fresh.verdict && <p className={`font-medium ${fresh.verdict.won ? 'text-good' : ''}`}>{fresh.verdict.text}</p>}
            {fresh.report.example && (
              <button type="button" className="link" onClick={() => watch(fresh.report.example!)}>Play an order that breaks it</button>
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
          <details className="mt-2">
            <summary className="font-medium">Give me a hint</summary>
            <p className="mt-1">{rewrite.hint}</p>
            <button type="button" className="link" onClick={showAnswer}>
              Show me one answer
            </button>
          </details>
        </GoalCard>
      </ul>
    </section>
  );
}
