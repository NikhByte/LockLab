import {
  ArrowLeftRight, Banknote, ClipboardList, CreditCard, Landmark, PackagePlus, ReceiptText, ShoppingCart,
  Smartphone, Stethoscope, Store, Tag, Wallet, type LucideIcon,
} from 'lucide-react';
import type { Scenario } from '../engine/scenarios.ts';
import type { AnomalyName, Db, Level, Op, Step, TxId } from '../engine/types.ts';

// The engine talks about T1 and rows. People don't. This file gives every scenario its
// characters and its everyday words, and nothing on the main screen says anything else.

export type Actor = { name: string; the: string; icon: LucideIcon };

export type Cell = {
  key: string;
  label: string;                        // on the card
  the: string;                          // in a sentence
  show: (value: number) => string;
  empty: string;                        // before it exists
  does?: (value: number) => string;     // '[ATM 1] ...'
  wants?: string;                       // '[Alice] wants to ...'
  skips?: string;                       // '[ATM 1] ...', when its own check says no
  isKey?: boolean;                      // not data, but the key to a list. Only shown when somebody uses it
};
export type Block = { id: string; title: string; icon: LucideIcon; cells: Cell[] };

export type Cast = {
  actors: Record<TxId, Actor>;
  blocks: Block[];
  counts?: (n: number, prefix: string, min: number) => string;   // '[The report] ...'
  notes: Record<string, (value: number) => string>;   // what an actor keeps in mind
  gaveUp?: string;
  goal: string;
  now: (rows: Record<string, number>) => string;
  broken: string;
  better: string;                       // what the smarter steps do
};

export const rupees = (n: number) => `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN')}`;
const three = (name: (n: number) => string, icon: LucideIcon): Record<TxId, Actor> => ({
  T1: { name: name(1), the: name(1), icon },
  T2: { name: name(2), the: name(2), icon },
  T3: { name: name(3), the: name(3), icon },
  T4: { name: name(4), the: name(4), icon },
});
// The stories have two people. More can join in the editor, under these names.
const extras = (who: string, icon: LucideIcon) => ({
  T3: { name: `Third ${who}`, the: `the third ${who}`, icon },
  T4: { name: `Fourth ${who}`, the: `the fourth ${who}`, icon },
});
const saw = (value: number) => `Saw ${rupees(value)}`;

const CASTS: Record<string, Cast> = {
  'lost-update': {
    actors: three((n) => `ATM ${n}`, Banknote),
    blocks: [
      { id: 'balance', title: 'Bank account', icon: Landmark, cells: [
        { key: 'balance', label: 'Balance', the: 'the account', show: rupees, empty: 'Nothing',
          does: (v) => `sets the balance to ${rupees(v)}`, skips: "takes nothing, because there isn't enough money" },
      ] },
      { id: 'cash_out:', title: 'Cash handed out', icon: Banknote, cells: (['T1', 'T2'] as const).map((tx, i) => ({
        key: `cash_out:${tx}`, label: `By ATM ${i + 1}`, the: 'the cash', show: rupees, empty: '₹0',
        does: (v) => `hands out ${rupees(v)}`, skips: 'hands out nothing',
      })) },
    ],
    notes: { bal: saw, took: (v) => (v ? 'Took the money' : 'Not enough money') },
    goal: 'Account and cash must add up to ₹5,000',
    now: (r) => {
      const cash = Object.entries(r).reduce((sum, [k, v]) => (k.startsWith('cash_out:') ? sum + v : sum), 0);
      return `${rupees(r.balance ?? 0)} + ${rupees(cash)} = ${rupees((r.balance ?? 0) + cash)}`;
    },
    broken: "The bank handed out ₹5,000 it didn't have.",
    better: 'Check the balance and take the money in one go.',
  },

  'dirty-read': {
    actors: {
      T1: { name: 'Payment', the: 'the payment', icon: CreditCard },
      T2: { name: 'Shop', the: 'the shop', icon: Store },
      ...extras('person', Store),
    },
    blocks: [
      { id: 'wallet', title: 'Wallet', icon: Wallet, cells: [
        { key: 'wallet', label: 'Balance', the: 'the wallet', show: rupees, empty: 'Nothing',
          does: (v) => `puts ${rupees(v)} in the wallet` },
      ] },
      { id: 'shipped', title: 'Phone', icon: Smartphone, cells: [
        { key: 'shipped', label: 'Delivery', the: 'the phone', show: (v) => (v ? 'Shipped' : 'Not shipped'), empty: 'Not shipped',
          does: (v) => (v ? 'ships the phone' : 'keeps the phone'), skips: "keeps the phone, because the money isn't there" },
      ] },
    ],
    notes: { money: saw },
    gaveUp: 'The payment fails, so everything it did is undone.',
    goal: 'Only ship the phone if the money is there',
    now: (r) => `${r.shipped ? 'Shipped' : 'Not shipped'}, ${rupees(r.wallet ?? 0)} in the wallet`,
    broken: 'The shop sent a phone nobody paid for.',
    better: 'The shop waits until the payment is finished.',
  },

  'non-repeatable': {
    actors: {
      T1: { name: 'Checkout', the: 'the checkout', icon: ShoppingCart },
      T2: { name: 'Shop owner', the: 'the shop owner', icon: Store },
      ...extras('person', Store),
    },
    blocks: [
      { id: 'price', title: 'Price tag', icon: Tag, cells: [
        { key: 'price', label: 'Price', the: 'the price', show: rupees, empty: 'Nothing',
          does: (v) => `changes the price to ${rupees(v)}` },
      ] },
      { id: 'bill:', title: 'Your bill', icon: ReceiptText, cells: [
        { key: 'bill:shown', label: 'Price you saw', the: 'the bill', show: rupees, empty: 'Empty', does: (v) => `notes ${rupees(v)} as the price you saw` },
        { key: 'bill:charged', label: 'Price you paid', the: 'the bill', show: rupees, empty: 'Empty', does: (v) => `charges you ${rupees(v)}` },
      ] },
    ],
    notes: { shown: (v) => `First saw ${rupees(v)}`, charged: (v) => `Then saw ${rupees(v)}` },
    goal: 'You must pay the price you saw',
    now: (r) => (r['bill:shown'] === undefined ? 'No bill yet' : `Saw ${rupees(r['bill:shown'])}, paid ${rupees(r['bill:charged'] ?? 0)}`),
    broken: 'You saw ₹500 but paid ₹800.',
    better: 'The checkout locks the price until you have paid.',
  },

  phantom: {
    actors: {
      T1: { name: 'Report', the: 'the report', icon: ClipboardList },
      T2: { name: 'Customer', the: 'the customer', icon: PackagePlus },
      ...extras('person', Store),
    },
    blocks: [
      { id: 'orders:', title: 'Orders', icon: ShoppingCart, cells: [1, 2, 3, 4].map((n) => ({
        key: `orders:${n}`, label: `Order ${n}`, the: `order ${n}`, show: rupees, empty: 'Not there yet',
        does: (v) => `places an order of ${rupees(v)}`, wants: 'place an order',
      })) },
      { id: 'report:', title: 'The report says', icon: ClipboardList, cells: [
        { key: 'report:first', label: 'First count', the: 'the report', show: String, empty: 'Empty', does: (v) => `writes down ${v} as its first count` },
        { key: 'report:second', label: 'Second count', the: 'the report', show: String, empty: 'Empty', does: (v) => `writes down ${v} as its second count` },
      ] },
    ],
    counts: (n) => `counts the orders of ₹1,000 or more and gets ${n}`,
    notes: { first: (v) => `First counted ${v}`, second: (v) => `Then counted ${v}` },
    goal: 'Both counts must be the same',
    now: (r) => (r['report:first'] === undefined ? 'No report yet' : `First ${r['report:first']}, then ${r['report:second'] ?? 'nothing'}`),
    broken: 'One report, two different answers.',
    better: 'Count once and use that number both times.',
  },

  'write-skew': {
    actors: {
      T1: { name: 'Alice', the: 'Alice', icon: Stethoscope },
      T2: { name: 'Bob', the: 'Bob', icon: Stethoscope },
      ...extras('doctor', Stethoscope),
    },
    blocks: [
      { id: 'doctors:', title: 'On call tonight', icon: ClipboardList, cells: ['Alice', 'Bob'].map((name) => ({
        key: `doctors:${name.toLowerCase()}`, label: name, the: `${name}'s entry`,
        show: (v) => (v ? 'On call' : 'Gone home'), empty: 'Not listed',
        does: (v) => (v ? 'goes on call' : 'signs off to go home'), wants: 'sign off', skips: 'stays, because someone has to',
      })) },
    ],
    counts: (n) => `checks the list and counts ${n} on call`,
    notes: {
      onCall: (v) => `Counted ${v} on call`,
      alice: (v) => (v ? 'Saw Alice on call' : 'Saw Alice gone'),
      bob: (v) => (v ? 'Saw Bob on call' : 'Saw Bob gone'),
    },
    goal: 'At least one doctor must stay',
    now: (r) => `${(r['doctors:alice'] ?? 0) + (r['doctors:bob'] ?? 0)} on call`,
    broken: 'Both doctors went home. Nobody is there for the patients.',
    better: 'Lock both names on the list before deciding.',
  },

  deadlock: {
    actors: three((n) => `Transfer ${n}`, ArrowLeftRight),
    blocks: ['A', 'B'].map((name) => ({
      id: `accounts:${name}`, title: `Account ${name}`, icon: Landmark, cells: [
        { key: `accounts:${name}`, label: 'Balance', the: `account ${name}`, show: rupees, empty: 'Nothing' },
      ],
    })),
    notes: {},
    goal: 'Both transfers must go through',
    now: (r) => `A has ${rupees(r['accounts:A'] ?? 0)}, B has ${rupees(r['accounts:B'] ?? 0)}`,
    broken: 'They blocked each other, so one transfer was cancelled.',
    better: 'Both transfers start with account A.',
  },
};

// Scenarios people make themselves bring their own words.
const madeCasts = new WeakMap<Scenario, Cast>();
export const giveCast = (sc: Scenario, cast: Cast): void => { madeCasts.set(sc, cast); };

export const castOf = (sc: Scenario): Cast => madeCasts.get(sc) ?? CASTS[sc.id]!;

const keysOf = (op: Op): string[] => ('key' in op ? [op.key] : []);

// Rows that only exist because somebody edited the steps still need a place on the board.
export function boardOf(sc: Scenario, steps: Step[]): Block[] {
  const used = new Set(steps.flatMap((s) => keysOf(s.op)));
  const blocks = castOf(sc).blocks.map((b) => (b.cells.some((c) => c.isKey && !used.has(c.key)) ? { ...b, cells: b.cells.filter((c) => !c.isKey || used.has(c.key)) } : b));
  const known = new Set(blocks.flatMap((b) => b.cells.map((c) => c.key)));
  const extra = [...used].filter((k) => !known.has(k));
  if (extra.length === 0) return blocks;
  const homeless = extra.filter((k) => !blocks.some((b) => b.id.endsWith(':') && k.startsWith(b.id)));
  const plain = (key: string): Cell => ({ key, label: key.split(':').at(-1)!, the: `"${key}"`, show: String, empty: 'Nothing' });
  const filled = blocks.map((b) => (b.id.endsWith(':')
    ? { ...b, cells: [...b.cells, ...extra.filter((k) => k.startsWith(b.id)).map((k) => ({ ...plain(k), show: b.cells.find((c) => !c.isKey)?.show ?? String }))] } : b));
  return homeless.length === 0 ? filled : [...filled, { id: 'extra', title: 'Your own data', icon: ClipboardList, cells: homeless.map(plain) }];
}

export function cellOf(sc: Scenario, steps: Step[], key: string): Cell {
  return boardOf(sc, steps).flatMap((b) => b.cells).find((c) => c.key === key)!;
}

export const LEVELS: { id: Level; name: string; means: string; term: string }[] = [
  { id: 'READ_UNCOMMITTED', name: 'None', means: 'Everyone sees everything, even unfinished changes.', term: 'Read uncommitted' },
  { id: 'READ_COMMITTED', name: 'Basic', means: 'You only see finished changes.', term: 'Read committed' },
  { id: 'REPEATABLE_READ', name: 'Snapshot', means: 'You work from a photo of the data, taken at your first look.', term: 'Repeatable read' },
  { id: 'SERIALIZABLE', name: 'Full', means: 'Whatever you look at stays still until you are done.', term: 'Serializable' },
];

// What to know about the real ones, checked by running every timing on both (npm run compare).
// usual: what you get when you don't ask for anything
export const DATABASES: Record<Db, { name: string; usual: Level; notes: Partial<Record<Level, string>> }> = {
  postgres: { name: 'PostgreSQL', usual: 'READ_COMMITTED', notes: {
    READ_UNCOMMITTED: 'PostgreSQL uses Basic instead.',
    SERIALIZABLE: 'PostgreSQL cancels people more often here.',
  } },
  mysql: { name: 'MySQL', usual: 'REPEATABLE_READ', notes: {
    REPEATABLE_READ: 'In MySQL the photo is only for looking. A change goes through even if somebody else was faster.',
  } },
};

export const PROBLEMS: Record<AnomalyName, { what: string; term: string }> = {
  DIRTY_READ: { what: 'It trusted a number that was never final.', term: 'dirty read' },
  NON_REPEATABLE_READ: { what: 'It looked twice and got two different answers.', term: 'non-repeatable read' },
  PHANTOM_READ: { what: 'It counted again and something new had appeared.', term: 'phantom read' },
  LOST_UPDATE: { what: 'It wrote over a change it never saw.', term: 'lost update' },
  WRITE_SKEW: { what: 'Each one relied on something the other was changing.', term: 'write skew' },
  DEADLOCK: { what: 'Each one was waiting for the other.', term: 'deadlock' },
};
