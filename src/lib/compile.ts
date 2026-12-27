import {
  Armchair, BedDouble, CalendarDays, CircleCheck, CircleUser, CreditCard, Database, Landmark, Package, ShoppingCart, Tag, Ticket, TicketPercent,
  Truck, User, Wallet, type LucideIcon,
} from 'lucide-react';
import { committedRows } from '../engine/mvcc.ts';
import { tryOrders } from '../engine/orders.ts';
import { createState, runToEnd } from '../engine/scheduler.ts';
import type { Scenario } from '../engine/scenarios.ts';
import type { Op, Step, TxId } from '../engine/types.ts';
import { giveCast, rupees, type Cast, type Cell } from './cast.ts';
import type { Action, Mine, Rule, Thing, Unit, When } from './mine.ts';

// Turns a scenario somebody made into one the engine can run and the picture can show.

const TX: TxId[] = ['T1', 'T2', 'T3'];

export const showAs = (unit: Unit) => (n: number): string =>
  (unit === 'money' ? rupees(n) : unit === 'yesno' ? (n >= 1 ? 'Yes' : 'No') : n.toLocaleString('en-IN'));

// ---- Names that work as SQL tables. 'Seats left' becomes seats_left. ----

const TAKEN_BY_SQL = new Set(('all and any as between by case check column constraint create current default delete desc distinct drop else end '
  + 'from group having in index insert into is join key left like limit not null offset on or order primary references right select '
  + 'set table then to true false union unique update user using values when where with').split(' '));

export function keysFor(things: Thing[]): Map<string, string> {
  const keys = new Map<string, string>();
  const used = new Set<string>();
  things.forEach((t, i) => {
    let base = t.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').slice(0, 20).replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(base)) base = `data_${base || i + 1}`;
    if (TAKEN_BY_SQL.has(base) || base in Object.prototype) base = `my_${base}`;
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    used.add(key);
    keys.set(t.id, key);
  });
  return keys;
}

// ---- Steps ----

function toOp(a: Action, key: (id: string) => string): Op {
  const guard = (w?: When) => (w && { onlyIf: w.kind === 'saw' ? { note: `${key(w.thing)}_seen`, atLeast: w.atLeast } : { note: `${key(w.thing)}_ok`, atLeast: 1 } });
  const row = key(a.thing);
  switch (a.do) {
    case 'look': return { kind: a.lock ? 'READ_FOR_UPDATE' : 'READ', key: row, as: `${row}_seen` };
    case 'set': return { kind: 'WRITE', key: row, value: a.to, ...guard(a.when) };
    case 'copy': return { kind: 'WRITE', key: row, value: { note: `${key(a.from)}_seen`, plus: 0 }, ...guard(a.when) };
    case 'change': return a.how === 'seen'
      ? { kind: 'WRITE', key: row, value: { note: `${row}_seen`, plus: a.by }, ...guard(a.when) }
      : { kind: 'INCREMENT', key: row, by: a.by, ...(a.atLeast !== undefined && { min: a.atLeast, as: `${row}_ok` }), ...guard(a.when) };
  }
}

export function lanesOf(mine: Mine): Step[][] {
  const keys = keysFor(mine.things);
  let id = 0;
  return mine.people.map((p, i) => [
    { kind: 'BEGIN' } as const,
    ...p.actions.map((a) => toOp(a, (thing) => keys.get(thing)!)),
    { kind: p.ends === 'finish' ? 'COMMIT' : 'ROLLBACK' } as const,
  ].map((op): Step => ({ id: ++id, tx: TX[i]!, op })));
}

// One step each, in turn. That's where people get in each other's way the most.
export function takeTurns(lanes: Step[][]): Step[] {
  const longest = Math.max(...lanes.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lanes.flatMap((l) => l[i] ?? [])).flat();
}

// ---- The rule ----

const sum = (rows: Record<string, number>, keys: string[]) => keys.reduce((n, k) => n + (rows[k] ?? 0), 0);

function checkFor(rule: Rule, key: (id: string) => string): (rows: Record<string, number>) => boolean {
  if (rule.kind === 'everyone') return () => true;
  if (rule.kind === 'same') return (r) => r[key(rule.a)] === r[key(rule.b)];
  const keys = rule.things.map(key), { is, value } = rule;
  return (r) => (is === 'exactly' ? sum(r, keys) === value : is === 'least' ? sum(r, keys) >= value : sum(r, keys) <= value);
}

const HOW = { exactly: 'exactly', least: 'at least', most: 'at most' };

export function ruleInWords({ rule, things }: Mine): string {
  const thing = (id: string) => things.find((t) => t.id === id)!;
  if (rule.kind === 'everyone') return 'Everyone must get through';
  if (rule.kind === 'same') return `${thing(rule.a).name} and ${thing(rule.b).name} must be the same`;
  const about = rule.things.map(thing), names = about.map((t) => t.name);
  if (about.length > 0 && about.every((t) => t.unit === 'yesno')) {
    if (about.length === 1) return `${names[0]} must be ${showAs('yesno')(rule.is === 'most' ? 0 : rule.value)}`;
    const how = HOW[rule.is];
    return `${how[0]!.toUpperCase()}${how.slice(1)} ${rule.value} must be Yes: ${names.join(', ')}`;
  }
  const show = showAs(about.length > 0 && about.every((t) => t.unit === 'money') ? 'money' : 'number');
  return `${names.join(' + ')} must be ${HOW[rule.is]} ${show(rule.value)}`;
}

function nowInWords({ rule, things }: Mine, key: (id: string) => string): Cast['now'] {
  const of = (id: string) => things.find((t) => t.id === id)!;
  const show = (r: Record<string, number>, id: string) => showAs(of(id).unit)(r[key(id)] ?? 0);
  if (rule.kind === 'same') return (r) => `${show(r, rule.a)} and ${show(r, rule.b)}`;
  if (rule.kind === 'everyone') return (r) => things.slice(0, 3).map((t) => `${t.name} ${show(r, t.id)}`).join(', ');
  const ids = rule.things, keys = ids.map(key);
  if (ids.length === 1) return (r) => show(r, ids[0]!);
  if (ids.every((id) => of(id).unit === 'yesno')) return (r) => `${sum(r, keys)} of ${ids.length}`;
  const total = showAs(ids.every((id) => of(id).unit === 'money') ? 'money' : 'number');
  return (r) => `${ids.map((id) => total(r[key(id)] ?? 0)).join(' + ')} = ${total(sum(r, keys))}`;
}

// ---- Words and icons ----

const ICONS: [RegExp, LucideIcon][] = [
  [/seat|chair/i, Armchair], [/room|bed|hotel/i, BedDouble], [/coupon|voucher|discount|code|uses/i, TicketPercent], [/ticket|pass/i, Ticket],
  [/wallet|cash|paid|pocket/i, Wallet], [/account|bank|balance|fund/i, Landmark], [/order|cart|basket/i, ShoppingCart], [/price|cost|charge|fee/i, Tag],
  [/date|day|slot|leave|shift|booking/i, CalendarDays], [/deliver|ship/i, Truck], [/admin|user|member|owner|access/i, CircleUser], [/card|payment/i, CreditCard],
];
export const iconFor = (t: Thing): LucideIcon =>
  ICONS.find(([word]) => word.test(t.name))?.[1] ?? (t.unit === 'money' ? Wallet : t.unit === 'yesno' ? CircleCheck : Package);

function castFor(mine: Mine, key: (id: string) => string): Cast {
  const cells = mine.things.map((t): Cell & { icon: LucideIcon } => ({
    key: key(t.id), label: t.name, the: t.name, show: showAs(t.unit), empty: 'Nothing', icon: iconFor(t),
    does: (v) => `changes ${t.name} to ${showAs(t.unit)(v)}`,
    skips: `leaves ${t.name} alone, because the check said no`,
  }));
  const person = (i: number) => {
    const name = mine.people[i]?.name ?? `Person ${i + 1}`;
    return { name, the: name, icon: User };
  };
  return {
    actors: { T1: person(0), T2: person(1), T3: person(2) },
    // one or two things get a card each, more share one
    blocks: cells.length <= 2
      ? cells.map((c) => ({ id: c.key, title: c.label, icon: c.icon, cells: [c] }))
      : [{ id: 'shared', title: 'The data', icon: Database, cells }],
    notes: Object.fromEntries(mine.things.flatMap((t) => [
      [`${key(t.id)}_seen`, (v: number) => `Saw ${t.name}: ${showAs(t.unit)(v)}`],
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
    rows: Object.fromEntries(mine.things.map((t) => [key(t.id), t.start])),
    tables: Object.fromEntries(mine.things.map((t) => [key(t.id), { table: key(t.id), column: 'value', idColumn: 'id', id: 1 }])),
    steps: takeTurns(lanesOf(mine)),
    invariant: { check: checkFor(mine.rule, key) },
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
  const lanes = TX.map((tx) => sc.steps.filter((s) => s.tx === tx)).filter((l) => l.length > 0);
  return everyOrder(lanes).some((order) => !sc.invariant.check(committedRows(runToEnd(createState(sc.rows, order.flat(), 'SERIALIZABLE')))));
}
