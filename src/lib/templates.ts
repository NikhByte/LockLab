import type { Action, Mine } from './mine.ts';

// Real situations to start from. Each one goes wrong as it stands, so there is something to see.

export type Template = { id: string; about: string; make: Omit<Mine, 'id'> };

const book = (): Action[] => [
  { do: 'look', thing: 'seats', lock: false },
  { do: 'change', thing: 'seats', by: -1, how: 'seen', when: { kind: 'saw', thing: 'seats', atLeast: 1 } },
  { do: 'change', thing: 'sold', by: 1, how: 'direct', when: { kind: 'saw', thing: 'seats', atLeast: 1 } },
];
const redeem = (): Action[] => [
  { do: 'look', thing: 'uses', lock: false },
  { do: 'set', thing: 'uses', to: 0, when: { kind: 'saw', thing: 'uses', atLeast: 1 } },
  { do: 'change', thing: 'given', by: 200, how: 'direct', when: { kind: 'saw', thing: 'uses', atLeast: 1 } },
];
const pay = (): Action[] => [
  { do: 'look', thing: 'wallet', lock: false },
  { do: 'change', thing: 'wallet', by: -800, how: 'seen', when: { kind: 'saw', thing: 'wallet', atLeast: 800 } },
  { do: 'change', thing: 'paid', by: 800, how: 'direct', when: { kind: 'saw', thing: 'wallet', atLeast: 800 } },
];
const leave = (me: string, other: string): Action[] => [
  { do: 'look', thing: other, lock: false },
  { do: 'set', thing: me, to: 0, when: { kind: 'saw', thing: other, atLeast: 1 } },
];

const join = (): Action[] => [
  { do: 'count', thing: 'signups', lock: false },
  { do: 'add', thing: 'signups', value: 1, when: { kind: 'saw', thing: 'signups', atMost: 2 } },
];
const order = (): Action[] => [
  { do: 'count', thing: 'orders', atLeast: 1000, lock: false },
  { do: 'add', thing: 'orders', value: 1500 },
  { do: 'change', thing: 'gifts', by: 1, how: 'direct', when: { kind: 'saw', thing: 'orders', atMost: 1 } },
];

export const templates: Template[] = [
  {
    id: 'seat', about: 'Two people book the same last seat, room or item.',
    make: {
      name: 'The last seat',
      people: [{ name: 'Rahul', actions: book(), ends: 'finish' }, { name: 'Priya', actions: book(), ends: 'finish' }],
      things: [{ id: 'seats', name: 'Seats left', unit: 'number', start: 1 }, { id: 'sold', name: 'Tickets sold', unit: 'number', start: 0 }],
      rule: { kind: 'total', things: ['seats', 'sold'], is: 'exactly', value: 1 },
    },
  },
  {
    id: 'coupon', about: 'A code that works once is used on two devices.',
    make: {
      name: 'The one-time coupon',
      people: [{ name: 'Phone', actions: redeem(), ends: 'finish' }, { name: 'Laptop', actions: redeem(), ends: 'finish' }],
      things: [{ id: 'uses', name: 'Uses left', unit: 'number', start: 1 }, { id: 'given', name: 'Discount given', unit: 'money', start: 0 }],
      rule: { kind: 'total', things: ['given'], is: 'most', value: 200 },
    },
  },
  {
    id: 'wallet', about: 'Two payments leave one wallet at the same time.',
    make: {
      name: 'The shared wallet',
      people: [{ name: 'Groceries', actions: pay(), ends: 'finish' }, { name: 'Taxi', actions: pay(), ends: 'finish' }],
      things: [{ id: 'wallet', name: 'Wallet', unit: 'money', start: 1000 }, { id: 'paid', name: 'Paid out', unit: 'money', start: 0 }],
      rule: { kind: 'total', things: ['wallet', 'paid'], is: 'exactly', value: 1000 },
    },
  },
  {
    id: 'admin', about: 'Everyone may leave, as long as somebody stays.',
    make: {
      name: 'The last admin',
      people: [{ name: 'Asha', actions: leave('asha', 'vikram'), ends: 'finish' }, { name: 'Vikram', actions: leave('vikram', 'asha'), ends: 'finish' }],
      things: [{ id: 'asha', name: "Asha's access", unit: 'yesno', start: 1 }, { id: 'vikram', name: "Vikram's access", unit: 'yesno', start: 1 }],
      rule: { kind: 'total', things: ['asha', 'vikram'], is: 'least', value: 1 },
    },
  },
  {
    id: 'class', about: 'A class with three places gets a fourth person.',
    make: {
      name: 'The full class',
      people: [{ name: 'Meera', actions: join(), ends: 'finish' }, { name: 'Kabir', actions: join(), ends: 'finish' }],
      things: [{ id: 'signups', name: 'Sign-ups', unit: 'list', start: 0, list: { each: 'nothing', entries: [1, 1] } }],
      rule: { kind: 'total', things: ['signups'], is: 'most', value: 3 },
    },
  },
  {
    id: 'gift', about: 'The first two orders of ₹1,000 or more get a gift.',
    make: {
      name: 'The free gift',
      people: [{ name: 'Sana', actions: order(), ends: 'finish' }, { name: 'Dev', actions: order(), ends: 'finish' }],
      things: [
        { id: 'orders', name: 'Orders', unit: 'list', start: 0, list: { each: 'money', entries: [400, 1200] } },
        { id: 'gifts', name: 'Gifts given', unit: 'number', start: 1 },
      ],
      rule: { kind: 'total', things: ['gifts'], is: 'most', value: 2 },
    },
  },
  {
    id: 'price', about: 'Something changes while someone is halfway through.',
    make: {
      name: 'The changing price',
      people: [
        { name: 'Customer', ends: 'finish', actions: [
          { do: 'look', thing: 'price', lock: false }, { do: 'copy', from: 'price', thing: 'shown' },
          { do: 'look', thing: 'price', lock: false }, { do: 'copy', from: 'price', thing: 'charged' },
        ] },
        { name: 'Shop owner', ends: 'finish', actions: [{ do: 'set', thing: 'price', to: 800 }] },
      ],
      things: [
        { id: 'price', name: 'Price', unit: 'money', start: 500 },
        { id: 'shown', name: 'Price shown', unit: 'money', start: 0 },
        { id: 'charged', name: 'Price charged', unit: 'money', start: 0 },
      ],
      rule: { kind: 'same', a: 'shown', b: 'charged' },
    },
  },
  {
    id: 'swap', about: 'Two jobs need the same two things, in opposite order.',
    make: {
      name: 'Money both ways',
      people: [
        { name: 'Rent', ends: 'finish', actions: [
          { do: 'change', thing: 'mine', by: -100, how: 'direct' }, { do: 'change', thing: 'yours', by: 100, how: 'direct' }] },
        { name: 'Refund', ends: 'finish', actions: [
          { do: 'change', thing: 'yours', by: -200, how: 'direct' }, { do: 'change', thing: 'mine', by: 200, how: 'direct' }] },
      ],
      things: [{ id: 'mine', name: "Rahul's account", unit: 'money', start: 1000 }, { id: 'yours', name: "Priya's account", unit: 'money', start: 1000 }],
      rule: { kind: 'everyone' },
    },
  },
];

export const blank: Omit<Mine, 'id'> = {
  name: 'My scenario',
  people: [{ name: 'Person 1', actions: [], ends: 'finish' }, { name: 'Person 2', actions: [], ends: 'finish' }],
  things: [{ id: 'd1', name: 'Items left', unit: 'number', start: 1 }],
  rule: { kind: 'total', things: ['d1'], is: 'least', value: 0 },
};
