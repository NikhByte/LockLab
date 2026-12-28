import { writeFileSync } from 'node:fs';
import pg from 'pg';
import { LEVEL_ORDER, rewrites } from '../src/engine/challenges.ts';
import { committedRows } from '../src/engine/mvcc.ts';
import { ordersOf } from '../src/engine/orders.ts';
import { createState, runToEnd } from '../src/engine/scheduler.ts';
import { scenarios, type Scenario } from '../src/engine/scenarios.ts';
import type { Level, Step, TxId } from '../src/engine/types.ts';
import { clickAround } from '../src/lib/clickAround.ts';
import { compile } from '../src/lib/compile.ts';
import { problemsIn } from '../src/lib/mine.ts';
import { smarterOf } from '../src/lib/smarter.ts';
import { templates } from '../src/lib/templates.ts';
import { PgLab, type Result } from './lab.ts';

// Runs every timing of every story and template twice, once here and once on a real PostgreSQL,
// and counts where the two end differently.
//
//   DATABASE_URL=postgres://user:password@localhost:5432/postgres npm run compare
//
// It makes its own databases (locklab_compare_1 and up) and removes them again.

const WORKERS = 8;
const LIMIT = Number(process.env.LIMIT ?? 1000);   // per scenario and level, a fixed random sample above this

const connect = (database?: string) => () => new pg.Client({
  ...(process.env.DATABASE_URL && { connectionString: process.env.DATABASE_URL }), ...(database && { database }),
});

type Case = { name: string; sc: Scenario; steps: Step[]; level: Level; limit?: number };
export type Row = {
  name: string; level: Level; tried: number;
  same: number; asBasic: number;                                // asBasic: the same as LockLab with basic protection
  badHere: number; badThere: number;
  otherVictim: number; onlyHere: number; onlyThere: number;   // who got cancelled: somebody else, only in LockLab, only in PostgreSQL
  overlapped: number;         // endings that no one-at-a-time order explains, only counted with full protection
  examples: string[];
};

const made = templates.map((t) => compile({ id: t.id, ...t.make }));
// Three people at once, and scenarios nobody would think of: random clicking in the maker.
const seat = templates[0]!.make;
const crowd = compile({ id: 'crowd', ...seat, people: [...seat.people, { ...seat.people[0]!, name: 'Zoya' }] });
const full = compile({ id: 'full', ...seat, people: [...seat.people, { ...seat.people[0]!, name: 'Zoya' }, { ...seat.people[0]!, name: 'Arjun' }] });
const random = Array.from({ length: 200 }, (_, seed) => ({ seed, mine: clickAround(templates[seed % 6]!.make, seed + 1, 3 + (seed % 20)) }))
  .filter(({ mine }) => problemsIn(mine).length === 0)
  .map(({ seed, mine }) => ({ name: `Random ${seed}`, sc: compile(mine) }));

const cases: Case[] = LEVEL_ORDER.flatMap((level) => [
  { name: 'The last seat, three people', sc: crowd, steps: crowd.steps, level },
  { name: 'The last seat, four people', sc: full, steps: full.steps, level },
  ...random.map(({ name, sc }) => ({ name, sc, steps: sc.steps, level, limit: 60 })),
  ...scenarios.flatMap((sc) => [{ name: sc.title, sc, steps: sc.steps, level }, { name: `${sc.title}, smarter`, sc, steps: rewrites[sc.id]!.solution, level }]),
  ...made.flatMap((sc) => {
    const fix = smarterOf(sc);
    return [{ name: `${sc.title} (template)`, sc, steps: sc.steps, level }, ...(fix ? [{ name: `${sc.title} (template), smarter`, sc, steps: fix.steps, level }] : [])];
  }),
]);

function here(sc: Scenario, order: Step[], level: Level): Result {
  const end = runToEnd(createState(sc.rows, order, level));
  const lost = Object.values(end.txs).filter((t) => t.status === 'ABORTED');
  return onlyUnwanted(order, { rows: committedRows(end), cancelled: Object.fromEntries(lost.map((t) => [t.id, 'cancelled'])) });
}

// Somebody who was going to give up anyway doesn't count as cancelled, on either side.
function onlyUnwanted(order: Step[], { rows, cancelled }: Result): Result {
  const asked = new Set<string>(order.filter((s) => s.op.kind === 'ROLLBACK').map((s) => s.tx));
  return { rows, cancelled: Object.fromEntries(Object.entries(cancelled).filter(([tx]) => !asked.has(tx))) };
}

const isBad = (sc: Scenario, r: Result) => (sc.bug === 'DEADLOCK' ? Object.keys(r.cancelled).length > 0 : !sc.invariant.check(r.rows));
const rowsText = (r: Result) => JSON.stringify(Object.entries(r.rows).toSorted(([a], [b]) => a.localeCompare(b)));
const who = (r: Result) => (Object.keys(r.cancelled) as TxId[]).toSorted().join('+');

const shuffles = <T>(xs: T[]): T[][] => (xs.length === 0 ? [[]] : xs.flatMap((x) => shuffles(xs.filter((y) => y !== x)).map((rest) => [x, ...rest])));

// Could this ending also come from everyone who got through going one after another?
function oneAtATime(sc: Scenario, steps: Step[]): (r: Result) => boolean {
  const people = [...new Set(steps.map((s) => s.tx))];
  const endings = new Map<string, Set<string>>();
  return (r) => {
    const through = people.filter((tx) => !(tx in r.cancelled)), key = through.join();
    if (!endings.has(key)) {
      endings.set(key, new Set(shuffles(through).map((line) => rowsText({
        rows: committedRows(runToEnd(createState(sc.rows, line.flatMap((tx) => steps.filter((s) => s.tx === tx)), 'SERIALIZABLE'))), cancelled: {},
      }))));
    }
    return endings.get(key)!.has(rowsText(r));
  };
}

const isSame = (a: Result, b: Result) => rowsText(a) === rowsText(b) && who(a) === who(b);

async function compareCase(lab: PgLab, { name, sc, steps, level, limit = LIMIT }: Case): Promise<Row> {
  await lab.setUp(sc, steps);
  const row: Row = { name, level, tried: 0, same: 0, asBasic: 0, badHere: 0, badThere: 0, otherVictim: 0, onlyHere: 0, onlyThere: 0, overlapped: 0, examples: [] };
  const alone = level === 'SERIALIZABLE' ? oneAtATime(sc, steps) : null;
  for (const order of ordersOf(steps, limit)) {
    const ours = here(sc, order, level), theirs = onlyUnwanted(order, await lab.play(sc, order, level));
    row.tried++;
    if (isBad(sc, ours)) row.badHere++;
    if (isBad(sc, theirs)) row.badThere++;
    if (alone) for (const r of [ours, theirs]) if (!alone(r)) row.overlapped++;
    if (isSame(ours, theirs)) row.same++;
    if (isSame(here(sc, order, 'READ_COMMITTED'), theirs)) row.asBasic++;
    if (isSame(ours, theirs)) continue;
    if (who(ours) && who(theirs)) row.otherVictim++;
    else if (who(ours)) row.onlyHere++;
    else if (who(theirs)) row.onlyThere++;
    if (row.examples.length < 2) row.examples.push(`${order.map((s) => `${s.tx}:${s.op.kind}`).join(' ')} | here ${rowsText(ours)} ${who(ours) || '-'} | there ${rowsText(theirs)} ${JSON.stringify(theirs.cancelled)}`);
  }
  return row;
}

const admin = connect()();
await admin.connect();
const version: string = (await admin.query('SHOW server_version')).rows[0].server_version;
const databases = Array.from({ length: WORKERS }, (_, i) => `locklab_compare_${i + 1}`);
const drop = async () => { for (const d of databases) await admin.query(`DROP DATABASE IF EXISTS ${d}`); };

const started = performance.now();
const queue = [...cases], rows: Row[] = [];
try {
  await drop();
  for (const d of databases) await admin.query(`CREATE DATABASE ${d}`);
  await Promise.all(databases.map(async (d) => {
    const lab = new PgLab(connect(d));
    await lab.open();
    for (let next = queue.shift(); next; next = queue.shift()) rows.push(await compareCase(lab, next));
    await lab.close();
  }));
} finally {
  await drop();
  await admin.end();
}

rows.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || cases.findIndex((c) => c.name === a.name) - cases.findIndex((c) => c.name === b.name));
const sum = (pick: (r: Row) => number, list = rows) => list.reduce((n, r) => n + pick(r), 0);
console.log(`PostgreSQL ${version}, ${sum((r) => r.tried)} timings in ${Math.round((performance.now() - started) / 1000)}s`);
for (const level of LEVEL_ORDER) {
  const at = rows.filter((r) => r.level === level);
  console.log(`\n${level}: ${sum((r) => r.same, at)} of ${sum((r) => r.tried, at)} end exactly the same, ${sum((r) => r.badHere, at)} go wrong here, ${sum((r) => r.badThere, at)} there`);
  if (level === 'READ_UNCOMMITTED') console.log(`PostgreSQL ends like our READ_COMMITTED in ${sum((r) => r.asBasic, at)} of them`);
  console.table(at.filter((r) => r.same < r.tried).map((r) => ({ name: r.name, tried: r.tried, same: r.same, badHere: r.badHere, badThere: r.badThere, otherVictim: r.otherVictim, onlyHere: r.onlyHere, onlyThere: r.onlyThere })));
}

// What LockLab promises: with basic and snapshot protection it behaves like PostgreSQL, except that
// in a deadlock either one may be the loser. With full protection, both always end as if people had
// gone one at a time.
const wrong = rows.filter((r) => {
  if (r.level === 'READ_COMMITTED' || r.level === 'REPEATABLE_READ') return r.badHere !== r.badThere || r.same + r.otherVictim < r.tried;
  return r.level === 'SERIALIZABLE' && r.overlapped > 0;
});
for (const r of wrong) console.log(`\nNOT AS PROMISED: ${r.name} at ${r.level}\n${r.examples.join('\n')}`);
console.log(wrong.length === 0 ? '\nEverything LockLab promises holds.' : `\n${wrong.length} promises broken.`);
process.exitCode = wrong.length === 0 ? 0 : 1;

if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ version, rows }, null, 1));
