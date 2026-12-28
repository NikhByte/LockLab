import {
  Armchair, BedDouble, CalendarDays, ClipboardList, CircleCheck, CircleUser, CreditCard, Database, Landmark, Package, ShoppingCart, Tag, Ticket, TicketPercent,
  Truck, User, Wallet, type LucideIcon,
} from 'lucide-react';
import { committedRows } from '../engine/mvcc.ts';
import { tryOrders } from '../engine/orders.ts';
import { createState, runToEnd } from '../engine/scheduler.ts';
import type { Scenario } from '../engine/scenarios.ts';
import { TX_IDS, type Op, type Step } from '../engine/types.ts';
import { giveCast, rupees, type Block, type Cast, type Cell } from './cast.ts';
import { fits, type Action, type Each, type Mine, type Thing, type Unit, type When } from './mine.ts';

// Turns a scenario somebody made into one the engine can run and the picture can show.


export const showAs = (unit: Unit) => (n: number): string =>
  (unit === 'money' ? rupees(n) : unit === 'yesno' ? (n >= 1 ? 'Yes' : 'No') : n.toLocaleString('en-IN'));

// ---- Names that work as SQL tables. 'Seats left' becomes seats_left. ----

// Words that PostgreSQL 19 or MySQL 8.4 doesn't accept as a table name, asked from the servers themselves.
const TAKEN_BY_SQL = new Set((''
  + 'accessible add all alter analyse analyze and any array as asc asensitive asymmetric authorization before between bigint binary blob both by call '
  + 'cascade case cast change char character check collate collation column concurrently condition constraint continue convert create cross cube cume_dist '
  + 'current_catalog current_date current_role current_schema current_time current_timestamp current_user cursor database databases day_hour '
  + 'day_microsecond day_minute day_second dec decimal declare default deferrable delayed delete dense_rank desc describe deterministic distinct '
  + 'distinctrow div do double drop dual each else elseif empty enclosed end escaped except exists exit explain false fetch first_value float float4 float8 '
  + 'for force foreign freeze from full fulltext function generated get grant group grouping groups having high_priority hour_microsecond hour_minute '
  + 'hour_second if ignore ilike in index infile initially inner inout insensitive insert int int1 int2 int3 int4 int8 integer intersect interval into '
  + 'io_after_gtids io_before_gtids is isnull iterate join json_table key keys kill lag last_value lateral lead leading leave left like limit linear lines '
  + 'load localtime localtimestamp lock long longblob longtext loop low_priority match maxvalue mediumblob mediumint mediumtext middleint '
  + 'minute_microsecond minute_second mod modifies natural no_write_to_binlog not notnull nth_value ntile null numeric of offset on only optimize '
  + 'optimizer_costs option optionally or order out outer outfile over overlaps partition percent_rank placing precision primary procedure purge qualify '
  + 'range rank read read_write reads real recursive references regexp release rename repeat replace require resignal restrict return returning revoke '
  + 'right rlike row row_number rows schema schemas second_microsecond select sensitive separator session_user set show signal similar smallint some '
  + 'spatial specific sql sql_big_result sql_calc_found_rows sql_small_result sqlexception sqlstate sqlwarning ssl starting stored straight_join symmetric '
  + 'system system_user table tablesample terminated then tinyblob tinyint tinytext to trailing trigger true undo union unique unlock unsigned update usage '
  + 'use user using utc_date utc_time utc_timestamp values varbinary varchar varcharacter variadic varying verbose virtual when where while window with '
  + 'write xor year_month zerofill ').split(' '));

// Rows that don't exist yet can't be locked. So every list has one extra row that stands for the whole list:
// whoever locks that row has the key, and everyone else who wants it waits.
const keyTo = (list: string) => `${list}_key`;

export function keysFor(things: Thing[]): Map<string, string> {
  const keys = new Map<string, string>();
  const used = new Set<string>();
  things.forEach((t, i) => {
    let base = t.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').slice(0, 20).replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(base)) base = `data_${base || i + 1}`;
    if (TAKEN_BY_SQL.has(base) || base in Object.prototype) base = `my_${base}`;
    // a list also needs a name for its key, see below
    const taken = (k: string) => used.has(k) || (t.unit === 'list' && used.has(keyTo(k)));
    let key = base;
    for (let n = 2; taken(key); n++) key = `${base}_${n}`;
    used.add(key);
    if (t.unit === 'list') used.add(keyTo(key));
    keys.set(t.id, key);
  });
  return keys;
}

// ---- Steps ----

function toOps(a: Action, key: (id: string) => string, nextEntry: (list: string) => string): Op[] {
  const guard = (w?: When) => (w && { onlyIf: w.kind === 'worked' ? { note: `${key(w.thing)}_ok`, atLeast: 1 }
    : w.atMost === undefined ? { note: `${key(w.thing)}_seen`, atLeast: w.atLeast } : { note: `${key(w.thing)}_seen`, atMost: w.atMost } });
  const row = key(a.thing);
  switch (a.do) {
    case 'look': return [{ kind: a.lock ? 'READ_FOR_UPDATE' : 'READ', key: row, as: `${row}_seen` }];
    case 'set': return [{ kind: 'WRITE', key: row, value: a.to, ...guard(a.when) }];
    case 'copy': return [{ kind: 'WRITE', key: row, value: { note: `${key(a.from)}_seen`, plus: 0 }, ...guard(a.when) }];
    case 'add': return [{ kind: 'WRITE', key: nextEntry(row), value: a.value, ...guard(a.when) }];
    case 'count': return [
      ...(a.lock ? [{ kind: 'READ_FOR_UPDATE', key: keyTo(row), as: `${keyTo(row)}_seen` } as const] : []),
      { kind: 'RANGE_READ', prefix: `${row}:`, min: a.atLeast ?? 0, as: `${row}_seen` },
    ];
    case 'change': return [a.how === 'seen'
      ? { kind: 'WRITE', key: row, value: { note: `${row}_seen`, plus: a.by }, ...guard(a.when) }
      : { kind: 'INCREMENT', key: row, by: a.by, ...(a.atLeast !== undefined && { min: a.atLeast, as: `${row}_ok` }), ...guard(a.when) }];
  }
}

// New entries are numbered on from the ones that are there: orders:4, orders:5, ...
function entryCounter(mine: Mine, keys: Map<string, string>): (list: string) => string {
  const last = new Map(mine.things.map((t) => [keys.get(t.id)!, t.list?.entries.length ?? 0]));
  return (list) => { const n = last.get(list)! + 1; last.set(list, n); return `${list}:${n}`; };
}

export function lanesOf(mine: Mine): Step[][] {
  const keys = keysFor(mine.things);
  let id = 0;
  const nextEntry = entryCounter(mine, keys);
  return mine.people.map((p, i) => [
    { kind: 'BEGIN' } as const,
    // a step that doesn't fit its data (yet) is left out until it does
    ...p.actions.filter((a) => fits(mine.things, a)).flatMap((a) => toOps(a, (thing) => keys.get(thing)!, nextEntry)),
    { kind: p.ends === 'finish' ? 'COMMIT' : 'ROLLBACK' } as const,
  ].map((op): Step => ({ id: ++id, tx: TX_IDS[i]!, op })));
}

// One step each, in turn. That's where people get in each other's way the most.
export function takeTurns(lanes: Step[][]): Step[] {
  const longest = Math.max(...lanes.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lanes.flatMap((l) => l[i] ?? [])).flat();
}

// ---- The rule ----

// For a list, what counts is how many entries it has.
const amountIn = (rows: Record<string, number>, key: string, isList: boolean) =>
  (isList ? Object.keys(rows).filter((k) => k.startsWith(`${key}:`)).length : rows[key] ?? 0);

function checkFor({ rule, things }: Mine, key: (id: string) => string): (rows: Record<string, number>) => boolean {
  const of = (r: Record<string, number>, id: string) => amountIn(r, key(id), things.find((t) => t.id === id)!.unit === 'list');
  if (rule.kind === 'everyone') return () => true;
  if (rule.kind === 'same') return (r) => of(r, rule.a) === of(r, rule.b);
  const { is, value } = rule, sum = (r: Record<string, number>) => rule.things.reduce((n, id) => n + of(r, id), 0);
  return (r) => (is === 'exactly' ? sum(r) === value : is === 'least' ? sum(r) >= value : sum(r) <= value);
}

const entries = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'entry' : 'entries'}`;
const HOW = { exactly: 'exactly', least: 'at least', most: 'at most' };

export function ruleInWords({ rule, things }: Mine): string {
  const thing = (id: string) => things.find((t) => t.id === id)!;
  if (rule.kind === 'everyone') return 'Everyone must get through';
  const called = (t: Thing) => (t.unit === 'list' ? `entries in ${t.name}` : t.name), start = (text: string) => text[0]!.toUpperCase() + text.slice(1);
  if (rule.kind === 'same') return start(`${called(thing(rule.a))} and ${called(thing(rule.b))} must be the same`);
  const about = rule.things.map(thing), names = about.map(called);
  if (about.length === 1 && about[0]!.unit === 'list') return `${about[0]!.name} must have ${HOW[rule.is]} ${entries(rule.value)}`;
  if (about.length > 0 && about.every((t) => t.unit === 'yesno')) {
    if (about.length === 1) return `${names[0]} must be ${showAs('yesno')(rule.is === 'most' ? 0 : rule.value)}`;
    const how = HOW[rule.is];
    return `${how[0]!.toUpperCase()}${how.slice(1)} ${rule.value} must be Yes: ${names.join(', ')}`;
  }
  const show = showAs(about.length > 0 && about.every((t) => t.unit === 'money') ? 'money' : 'number');
  return start(`${names.join(' + ')} must be ${HOW[rule.is]} ${show(rule.value)}`);
}

function nowInWords({ rule, things }: Mine, key: (id: string) => string): Cast['now'] {
  const of = (id: string) => things.find((t) => t.id === id)!;
  const amount = (r: Record<string, number>, id: string) => amountIn(r, key(id), of(id).unit === 'list');
  const show = (r: Record<string, number>, id: string) => (of(id).unit === 'list' ? entries(amount(r, id)) : showAs(of(id).unit)(amount(r, id)));
  if (rule.kind === 'same') return (r) => `${show(r, rule.a)} and ${show(r, rule.b)}`;
  if (rule.kind === 'everyone') return (r) => things.slice(0, 3).map((t) => `${t.name} ${show(r, t.id)}`).join(', ');
  const ids = rule.things, sum = (r: Record<string, number>) => ids.reduce((n, id) => n + amount(r, id), 0);
  if (ids.length === 1) return (r) => show(r, ids[0]!);
  if (ids.every((id) => of(id).unit === 'yesno')) return (r) => `${sum(r)} of ${ids.length}`;
  const total = showAs(ids.every((id) => of(id).unit === 'money') ? 'money' : 'number');
  return (r) => `${ids.map((id) => total(amount(r, id))).join(' + ')} = ${total(sum(r))}`;
}

// ---- Words and icons ----

const ICONS: [RegExp, LucideIcon][] = [
  [/seat|chair/i, Armchair], [/room|bed|hotel/i, BedDouble], [/coupon|voucher|discount|code|uses/i, TicketPercent], [/ticket|pass/i, Ticket],
  [/wallet|cash|paid|pocket/i, Wallet], [/account|bank|balance|fund/i, Landmark], [/order|cart|basket/i, ShoppingCart], [/price|cost|charge|fee/i, Tag],
  [/date|day|slot|leave|shift|booking/i, CalendarDays], [/deliver|ship/i, Truck], [/admin|user|member|owner|access/i, CircleUser], [/card|payment/i, CreditCard],
];
export const iconFor = (t: Thing): LucideIcon =>
  ICONS.find(([word]) => word.test(t.name))?.[1] ?? (t.unit === 'money' ? Wallet : t.unit === 'yesno' ? CircleCheck : t.unit === 'list' ? ClipboardList : Package);

const showEntry = (each: Each) => (n: number): string => (each === 'nothing' ? 'There' : showAs(each)(n));

// A list shows the entries it has and the ones somebody is going to add.
function listBlocks(mine: Mine, key: (id: string) => string): Block[] {
  const next = entryCounter(mine, new Map(mine.things.map((t) => [t.id, key(t.id)])));
  const added = mine.people.flatMap((p) => p.actions.flatMap((a) => (a.do === 'add' && fits(mine.things, a) ? [{ id: a.thing, by: p.name, key: next(key(a.thing)) }] : [])));
  return mine.things.filter((t) => t.unit === 'list').map((t) => {
    const show = showEntry(t.list!.each), row = key(t.id);
    const entry = (k: string, label: string): Cell => ({
      key: k, label, the: `an entry in ${t.name}`, show, empty: 'Not there yet', wants: `add to ${t.name}`,
      does: (v) => (t.list!.each === 'nothing' ? `adds an entry to ${t.name}` : `adds an entry of ${show(v)} to ${t.name}`),
      skips: `adds nothing to ${t.name}, because the check said no`,
    });
    const news = added.filter((a) => a.id === t.id);
    return {
      id: `${row}:`, title: t.name, icon: iconFor(t), cells: [
        { key: keyTo(row), label: 'The key', the: `the key to ${t.name}`, show: () => 'Key', empty: 'Free', isKey: true },
        ...t.list!.entries.map((_, i) => entry(`${row}:${i + 1}`, `Entry ${i + 1}`)),
        ...news.map((a, i) => entry(a.key, `By ${a.by}${news.slice(0, i).some((b) => b.by === a.by) ? ', again' : ''}`)),
      ],
    };
  });
}

function castFor(mine: Mine, key: (id: string) => string): Cast {
  const single = mine.things.filter((t) => t.unit !== 'list');
  const cells = single.map((t): Cell & { icon: LucideIcon } => ({
    key: key(t.id), label: t.name, the: t.name, show: showAs(t.unit), empty: 'Nothing', icon: iconFor(t),
    does: (v) => `changes ${t.name} to ${showAs(t.unit)(v)}`,
    skips: `leaves ${t.name} alone, because the check said no`,
  }));
  const person = (i: number) => {
    const name = mine.people[i]?.name ?? `Person ${i + 1}`;
    return { name, the: name, icon: User };
  };
  return {
    actors: { T1: person(0), T2: person(1), T3: person(2), T4: person(3) },
    // one or two things get a card each, more share one
    blocks: [
      ...(cells.length <= 2
        ? cells.map((c) => ({ id: c.key, title: c.label, icon: c.icon, cells: [c] }))
        : [{ id: 'shared', title: 'The data', icon: Database, cells }]),
      ...listBlocks(mine, key),
    ],
    counts: (n, prefix, min) => {
      const t = mine.things.find((x) => `${key(x.id)}:` === prefix)!;
      return min > 0 ? `counts the entries of ${showEntry(t.list!.each)(min)} or more in ${t.name} and gets ${n}` : `counts ${t.name} and gets ${n}`;
    },
    notes: Object.fromEntries(mine.things.flatMap((t) => [
      [`${key(t.id)}_seen`, (v: number) => (t.unit === 'list' ? `Counted ${v} in ${t.name}` : `Saw ${t.name}: ${showAs(t.unit)(v)}`)],
      [`${keyTo(key(t.id))}_seen`, () => `Took the key to ${t.name}`],
      [`${key(t.id)}_ok`, (v: number) => (v ? `${t.name}: there was enough` : `${t.name}: not enough`)],
    ])),
    goal: ruleInWords(mine),
    now: nowInWords(mine, key),
    broken: mine.rule.kind === 'everyone' ? 'Someone got cancelled, and that breaks your rule.' : 'That breaks your rule.',
    better: '',
  };
}

const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function storyOf(mine: Mine): string {
  const touches = (p: Mine['people'][number], id: string) => p.actions.some((a) => a.thing === id || (a.do === 'copy' && a.from === id));
  const shared = mine.things.filter((t) => mine.people.filter((p) => touches(p, t.id)).length > 1).map((t) => t.name);
  const who = list(mine.people.map((p) => p.name));
  if (mine.people.some((p) => p.actions.length === 0)) return 'Give everyone at least one step to see what happens.';
  return shared.length > 0 ? `${who} use ${list(shared)} at the same moment.` : `${who} never touch the same data, so they can't get in each other's way.`;
}

// ---- All together ----

const madeFrom = new WeakMap<Scenario, Mine>();
export const mineOf = (sc: Scenario): Mine | undefined => madeFrom.get(sc);

// Half-finished scenarios get a picture too, so empty names need something to show.
const withNames = (m: Mine): Mine => ({
  ...m,
  people: m.people.map((p, i) => ({ ...p, name: p.name.trim() || `Person ${i + 1}` })),
  things: m.things.map((t, i) => ({ ...t, name: t.name.trim() || `Data ${i + 1}` })),
});

export function compile(made: Mine): Scenario {
  const mine = withNames(made);
  const keys = keysFor(mine.things);
  const key = (id: string) => keys.get(id)!;
  const sc: Scenario = {
    id: mine.id, title: mine.name.trim() || 'My scenario', story: storyOf(mine),
    bug: mine.rule.kind === 'everyone' ? 'DEADLOCK' : null,   // 'someone got cancelled' is what counts as going wrong
    startLevel: 'READ_COMMITTED',
    rows: Object.fromEntries(mine.things.flatMap((t) => (t.list
      ? [[keyTo(key(t.id)), 1], ...t.list.entries.map((n, i) => [`${key(t.id)}:${i + 1}`, n])] : [[key(t.id), t.start]]))),
    tables: Object.fromEntries(mine.things.flatMap((t) => {
      const one = (table: string) => [table, { table, column: 'value', idColumn: 'id', id: 1 }];
      return t.list ? [one(keyTo(key(t.id))), [`${key(t.id)}:`, { table: key(t.id), column: 'value', idColumn: 'id' }]] : [one(key(t.id))];
    })),
    steps: takeTurns(lanesOf(mine)),
    invariant: { check: checkFor(mine, key) },
  };
  // Open on a timing that goes wrong, if there is one. That's what people came to see.
  sc.steps = tryOrders(sc, sc.steps, sc.startLevel).example ?? sc.steps;
  giveCast(sc, castFor(mine, key));
  madeFrom.set(sc, made);
  return sc;
}

const everyOrder = <T>(xs: T[]): T[][] => (xs.length === 0 ? [[]] : xs.flatMap((x) => everyOrder(xs.filter((y) => y !== x)).map((rest) => [x, ...rest])));

// If the rule breaks even when people politely go one at a time, no protection can help: the steps or the rule are off.
export function breaksOneAtATime(sc: Scenario): boolean {
  const lanes = TX_IDS.map((tx) => sc.steps.filter((s) => s.tx === tx)).filter((l) => l.length > 0);
  return everyOrder(lanes).some((order) => !sc.invariant.check(committedRows(runToEnd(createState(sc.rows, order.flat(), 'SERIALIZABLE')))));
}
