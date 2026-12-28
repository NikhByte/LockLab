import { waitForEdges } from '../engine/deadlock.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { EngineState, Step, TxId } from '../engine/types.ts';
import { boardOf, castOf, cellOf } from './cast.ts';

export const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// What just happened, the way you'd tell it to a friend.
export function tell(sc: Scenario, steps: Step[], now: EngineState): string {
  const cast = castOf(sc);
  const event = now.events.at(-1);
  if (!event) return '';
  if (event.kind === 'STUCK') return 'Everyone is waiting for someone else, so nothing can happen.';

  const the = (id: TxId) => cast.actors[id].the;
  const who = the(event.tx!);
  const { op } = steps.find((s) => s.id === event.stepId)!;
  const cell = 'key' in op ? cellOf(sc, steps, op.key) : null;
  const say = (rest: string) => upper(`${who} ${rest}.`);

  if (event.deadlock) {
    const { cycle, victims } = event.deadlock;
    return upper(`${list(cycle.map(the))} are waiting for each other. Neither can move, so ${list(victims.map(the))} gets cancelled.`);
  }
  if (event.kind === 'BLOCKED') {
    const holders = waitForEdges(now).filter((e) => e.from === event.tx).map((e) => e.to);
    const locked = now.held.some((l) => l.mode === 'X' && holders.includes(l.tx)
      && (l.key === (cell?.key ?? '') || (op.kind === 'RANGE_READ' && l.key.startsWith(op.prefix))));
    const inList = !cell || boardOf(sc, steps).some((b) => b.id.endsWith(':') && b.cells.some((c) => c.key === cell.key));
    const looking = op.kind === 'READ' || op.kind === 'READ_FOR_UPDATE' || op.kind === 'RANGE_READ';
    const goal = cell?.isKey ? `take ${cell.the}` : looking ? `look at ${cell?.the ?? 'the list'}` : cell!.wants ?? `change ${cell!.the}`;
    const busy = `${list(holders.map(the))} ${holders.length > 1 ? 'are' : 'is'}`;
    return say(`wants to ${goal}, but ${locked ? `${busy} still busy with it` : `${busy} still looking at ${inList ? 'the list' : 'it'}`}. So ${who} has to wait`);
  }
  if (event.kind === 'ABORTED' && op.kind !== 'ROLLBACK') {
    return say(`gets cancelled, because ${cell!.the} changed in the meantime`);
  }
  if (event.kind === 'SKIPPED' && ['COMMITTED', 'ABORTED'].includes(now.txs[event.tx!]!.status)) {
    return say('is already finished, so nothing happens');
  }

  const quote = (value: number) => (/^[A-Za-z]/.test(cell!.show(value)) ? `“${cell!.show(value)}”` : cell!.show(value));
  const saved = (name: string) => now.txs[event.tx!]!.notes[name] ?? 0;
  switch (op.kind) {
    case 'BEGIN': return say('starts');
    case 'READ': return say(`looks at ${cell!.the} and sees ${quote(saved(op.as))}`);
    case 'READ_FOR_UPDATE': return cell!.isKey ? say(`takes ${cell!.the}, so anyone else who needs it has to wait`) : say(`looks at ${cell!.the}, sees ${quote(saved(op.as))}, and locks it`);
    case 'RANGE_READ': return say(cast.counts?.(saved(op.as), op.prefix, op.min) ?? `counts ${saved(op.as)}`);
    case 'WRITE': {
      if (event.kind === 'SKIPPED') return say(cell!.skips ?? 'changes nothing, because its own check says no');
      const value = now.versions.at(-1)!.value;
      return `${say(cell!.does?.(value) ?? `changes ${cell!.the} to ${cell!.show(value)}`)} Not final yet.`;
    }
    case 'INCREMENT': {
      if (event.kind === 'SKIPPED') return say(cell!.skips ?? 'changes nothing, because there is not enough');
      const amount = cell!.show(Math.abs(op.by));
      return `${say(op.by < 0 ? `takes ${amount} out of ${cell!.the}` : `puts ${amount} into ${cell!.the}`)} Not final yet.`;
    }
    case 'COMMIT': return say(now.versions.some((v) => v.by === event.tx) ? "finishes, and now it's final" : 'finishes');
    case 'ROLLBACK': return cast.gaveUp ?? say('gives up, so everything it did is undone');
  }
}
