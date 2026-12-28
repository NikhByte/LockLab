import { writeFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import pg from 'pg';
import { LEVEL_ORDER, rewrites } from '../src/engine/challenges.ts';
import { committedRows } from '../src/engine/mvcc.ts';
import { ordersOf } from '../src/engine/orders.ts';
import { createState, runToEnd } from '../src/engine/scheduler.ts';
import { scenarios, type Scenario } from '../src/engine/scenarios.ts';
import type { Db, Level, Step, TxId } from '../src/engine/types.ts';
import { clickAround } from '../src/lib/clickAround.ts';
import { compile } from '../src/lib/compile.ts';
import { problemsIn, type Action } from '../src/lib/mine.ts';
import { smarterOf } from '../src/lib/smarter.ts';
import { templates } from '../src/lib/templates.ts';
import { MyLab, PgLab, type Lab, type Result } from './lab.ts';

// Runs every timing of every story and template twice, once here and once on a real database,
// and counts where the two end differently.
//
//   DATABASE_URL=postgres://user:password@localhost:5432/postgres npm run compare
//   DATABASE_URL=mysql://user:password@localhost:3306 npm run compare
//
// It makes its own databases (locklab_compare_1 and up) and removes them again.
// ONLY='The last seat' plays just the scenarios with that in their name, LIMIT=60 a sample of each.

const WORKERS = 8;
const LIMIT = Number(process.env.LIMIT ?? 1000);   // per scenario and level, a fixed random sample above this

const url = process.env.DATABASE_URL;
const db: Db = url?.startsWith('mysql:') || process.env.MYSQL_SOCKET ? 'mysql' : 'postgres';
const NAME = db === 'mysql' ? 'MySQL' : 'PostgreSQL';

// Where LockLab promises the same ending. PostgreSQL has nothing below basic, and full works differently everywhere.
const isPromised = (level: Level) => level === 'READ_COMMITTED' || level === 'REPEATABLE_READ' || (level === 'READ_UNCOMMITTED' && db === 'mysql');

type Case = { name: string; sc: Scenario; steps: Step[]; level: Level; limit?: number };
export type Row = {
  name: string; level: Level; tried: number;
  same: number; asBasic: number;                                // asBasic: the same as LockLab with basic protection
  badHere: number; badThere: number;
  otherVictim: number; onlyHere: number; onlyThere: number;   // who got cancelled: somebody else, only in LockLab, only in the real one
  jumped: number;             // somebody who came later got the row first
  overlapped: number;         // endings that no one-at-a-time order explains, only counted with full protection
  examples: string[];
};

const made = templates.map((t) => compile({ id: t.id, ...t.make }));
// Three people at once, and scenarios nobody would think of: random clicking in the maker.
const seat = templates[0]!.make;
const crowd = compile({ id: 'crowd', ...seat, people: [...seat.people, { ...seat.people[0]!, name: 'Zoya' }] });
const full = compile({ id: 'full', ...seat, people: [...seat.people, { ...seat.people[0]!, name: 'Zoya' }, { ...seat.people[0]!, name: 'Arjun' }] });

// Corners the templates don't reach, where the two databases have rules of their own.
const take = (atLeast: number): Action => ({ do: 'change', thing: 'seats', by: -1, how: 'direct', atLeast });
const add = (thing: string): Action => ({ do: 'change', thing, by: 1, how: 'direct' });
const sell: Action = { ...add('sold'), when: { kind: 'worked', thing: 'seats' } } as Action;
const corner = (name: string, start: number, ...people: Action[][]) => compile({
  ...seat, id: name, name, things: [{ ...seat.things[0]!, start }, seat.things[1]!],
  people: people.map((actions, i) => ({ name: `Person ${i + 1}`, actions, ends: 'finish' })),
});
const corners = [
  corner('Taking while somebody restocks', 0, [add('seats')], [take(1), sell]),
  corner('Looking first, locking later', 1, ...[0, 1].map((): Action[] => [
    { do: 'look', thing: 'seats', lock: false }, { do: 'look', thing: 'seats', lock: true },
    { do: 'change', thing: 'seats', by: -1, how: 'seen', when: { kind: 'saw', thing: 'seats', atLeast: 1 } },
    { ...add('sold'), when: { kind: 'saw', thing: 'seats', atLeast: 1 } } as Action,
  ])),
  corner('Too few, then something else', 1, [take(5), add('sold')], [add('sold'), add('seats')]),
  corner('Too few after waiting', 5, [take(5), add('sold')], [take(1)], [add('sold'), add('seats')]),
];

const random = Array.from({ length: 200 }, (_, seed) => ({ seed, mine: clickAround(templates[seed % templates.length]!.make, seed + 1, 3 + (seed % 20)) }))
  .filter(({ mine }) => problemsIn(mine).length === 0)
  .map(({ seed, mine }) => ({ name: `Random ${seed}`, sc: compile(mine) }));

const cases: Case[] = LEVEL_ORDER.flatMap((level) => [
  { name: 'The last seat, three people', sc: crowd, steps: crowd.steps, level },
  { name: 'The last seat, four people', sc: full, steps: full.steps, level },
  ...corners.map((sc) => ({ name: sc.title, sc, steps: sc.steps, level })),
  ...random.map(({ name, sc }) => ({ name, sc, steps: sc.steps, level, limit: 60 })),
  ...scenarios.flatMap((sc) => [{ name: sc.title, sc, steps: sc.steps, level }, { name: `${sc.title}, smarter`, sc, steps: rewrites[sc.id]!.solution, level }]),
  ...made.flatMap((sc) => {
    const fix = smarterOf(sc, db);
    return [{ name: `${sc.title} (template)`, sc, steps: sc.steps, level }, ...(fix ? [{ name: `${sc.title} (template), smarter`, sc, steps: fix.steps, level }] : [])];
  }),
]);

function here(sc: Scenario, order: Step[], level: Level): Result {
  const end = runToEnd(createState(sc.rows, order, level, db));
  const lost = Object.values(end.txs).filter((t) => t.status === 'ABORTED');
  const losers = end.events.flatMap((e) => e.deadlock?.victims ?? []);
  return { rows: committedRows(end), cancelled: Object.fromEntries(lost.map((t) => [t.id, losers.includes(t.id) ? 'deadlock' : 'cancelled'])) };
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

// Both had to break a deadlock, and picked somebody else to cancel. That explains any difference after it.
const losersOf = (r: Result) => Object.entries(r.cancelled).filter(([, why]) => why === 'deadlock').map(([tx]) => tx).toSorted().join('+');
const pickedAnother = (a: Result, b: Result) => losersOf(a) !== '' && losersOf(b) !== '' && losersOf(a) !== losersOf(b);

const isSame = (a: Result, b: Result) => rowsText(a) === rowsText(b) && who(a) === who(b);

// With three or more people, the real thing doesn't always serve those who wait for a row in the order they
// came. That ends exactly like a timing in which one of them was a bit later, so look for one.
function jumpedTheLine(sc: Scenario, order: Step[], level: Level, theirs: Result): boolean {
  if (new Set(order.map((s) => s.tx)).size < 3) return false;
  return order.some(({ tx }, from) => order.some((_, to) => {
    if (to <= from || order[to]!.tx === tx) return false;
    const between = order.slice(from, to + 1);
    const later = [...order.slice(0, from), ...between.filter((s) => s.tx !== tx), ...between.filter((s) => s.tx === tx), ...order.slice(to + 1)];
    return isSame(onlyUnwanted(order, here(sc, later, level)), theirs);
  }));
}

async function compareCase(lab: Lab, { name, sc, steps, level, limit = LIMIT }: Case): Promise<Row> {
  await lab.setUp(sc, steps);
  const row: Row = { name, level, tried: 0, same: 0, asBasic: 0, badHere: 0, badThere: 0, otherVictim: 0, onlyHere: 0, onlyThere: 0, jumped: 0, overlapped: 0, examples: [] };
  const alone = level === 'SERIALIZABLE' ? oneAtATime(sc, steps) : null;
  for (const order of ordersOf(steps, limit)) {
    const oursAll = here(sc, order, level), theirsAll = await lab.play(sc, order, level);
    const ours = onlyUnwanted(order, oursAll), theirs = onlyUnwanted(order, theirsAll);
    row.tried++;
    if (isBad(sc, ours)) row.badHere++;
    if (isBad(sc, theirs)) row.badThere++;
    if (alone) for (const r of [ours, theirs]) if (!alone(r)) row.overlapped++;
    if (isSame(ours, theirs)) row.same++;
    if (isSame(onlyUnwanted(order, here(sc, order, 'READ_COMMITTED')), theirs)) row.asBasic++;
    if (isSame(ours, theirs)) continue;
    if (pickedAnother(oursAll, theirsAll)) { row.otherVictim++; if (level !== 'SERIALIZABLE') continue; }
    else if (isPromised(level) && jumpedTheLine(sc, order, level, theirs)) { row.jumped++; continue; }
    else if (who(ours)) row.onlyHere++;
    else if (who(theirs)) row.onlyThere++;
    if (row.examples.length < 2) row.examples.push(`${order.map((s) => `${s.tx}:${s.op.kind}`).join(' ')} | here ${rowsText(ours)} ${who(ours) || '-'} | there ${rowsText(theirs)} ${JSON.stringify(theirs.cancelled)}`);
  }
  return row;
}

// The two need different ways to log in, to make databases and to throw them away. The rest is the same.
type Server = { version: string; run: (sql: string) => Promise<unknown>; lab: (database: string) => Lab; dropSql: (database: string) => string; end: () => Promise<void> };

async function connectPostgres(): Promise<Server> {
  const connect = (database?: string) => new pg.Client({ ...(url && { connectionString: url }), ...(database && { database }) });
  const admin = connect();
  await admin.connect();
  return {
    version: (await admin.query('SHOW server_version')).rows[0].server_version, run: (sql) => admin.query(sql),
    lab: (d) => new PgLab(() => connect(d)), dropSql: (d) => `DROP DATABASE IF EXISTS ${d} WITH (FORCE)`, end: () => admin.end(),
  };
}

async function connectMysql(): Promise<Server> {
  const options = url ? { uri: url } : { socketPath: process.env.MYSQL_SOCKET!, user: process.env.MYSQL_USER ?? 'root' };
  const admin = await mysql.createConnection(options);
  const [rows] = await admin.query<mysql.RowDataPacket[]>('SELECT version() AS version');
  return { version: rows[0]!.version, run: (sql) => admin.query(sql), lab: (d) => new MyLab(options, d), dropSql: (d) => `DROP DATABASE IF EXISTS ${d}`, end: () => admin.end() };
}

const server = db === 'mysql' ? await connectMysql() : await connectPostgres();
const databases = Array.from({ length: WORKERS }, (_, i) => `locklab_compare_${i + 1}`);
const drop = async () => { for (const d of databases) await server.run(server.dropSql(d)); };

const started = performance.now();
const queue = cases.filter((c) => c.name.includes(process.env.ONLY ?? '')), rows: Row[] = [];
try {
  await drop();
  for (const d of databases) await server.run(`CREATE DATABASE ${d}`);
  await Promise.all(databases.map(async (d) => {
    const lab = server.lab(d);
    await lab.open();
    for (let next = queue.shift(); next; next = queue.shift()) rows.push(await compareCase(lab, next));
    await lab.close();
  }));
} catch (error) {
  console.error(error);   // now, before cleaning up can fail too
  throw error;
} finally {
  await drop();
  await server.end();
}

rows.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || cases.findIndex((c) => c.name === a.name) - cases.findIndex((c) => c.name === b.name));
const sum = (pick: (r: Row) => number, list = rows) => list.reduce((n, r) => n + pick(r), 0);
console.log(`${NAME} ${server.version}, ${sum((r) => r.tried)} timings in ${Math.round((performance.now() - started) / 1000)}s`);
for (const level of LEVEL_ORDER) {
  const at = rows.filter((r) => r.level === level);
  console.log(`\n${level}: ${sum((r) => r.same, at)} of ${sum((r) => r.tried, at)} end exactly the same, ${sum((r) => r.badHere, at)} go wrong here, ${sum((r) => r.badThere, at)} there`);
  if (level === 'READ_UNCOMMITTED' && db === 'postgres') console.log(`PostgreSQL ends like our READ_COMMITTED in ${sum((r) => r.asBasic, at)} of them`);
  console.table(at.filter((r) => r.same < r.tried).map((r) => ({ name: r.name, tried: r.tried, same: r.same, badHere: r.badHere, badThere: r.badThere, otherVictim: r.otherVictim, jumped: r.jumped, onlyHere: r.onlyHere, onlyThere: r.onlyThere })));
}

// What LockLab promises: with basic and snapshot protection it behaves like the real one, except that
// in a deadlock either one may be the loser. With full protection, both always end as if people had
// gone one at a time.
const wrong = rows.filter((r) => {
  if (isPromised(r.level)) return r.same + r.otherVictim + r.jumped < r.tried;
  return r.level === 'SERIALIZABLE' && r.overlapped > 0;
});
for (const r of wrong) console.log(`\nNOT AS PROMISED: ${r.name} at ${r.level}\n${r.examples.join('\n')}`);
console.log(wrong.length === 0 ? '\nEverything LockLab promises holds.' : `\n${wrong.length} promises broken.`);
process.exitCode = wrong.length === 0 ? 0 : 1;

if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ db, version: server.version, rows }, null, 1));
