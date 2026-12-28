# How LockLab works

## The one rule

`step(state)` returns a new state. It never changes the old one, reads the clock, or uses unseeded randomness.

`runAll` calls `step` until nothing is left and keeps every state. The screen shows one state from that list, so stepping back is only moving a number.

```mermaid
flowchart LR
  S[Scenario and steps] --> R[runAll]
  L[Isolation level and database] --> R
  R --> H[List of states]
  H --> C[Cursor]
  C --> SC[sceneOf: who acts, what moves, who waits]
  C --> T[tell: one plain sentence]
  SC --> UI[The picture]
  T --> UI
```

## One step

```mermaid
flowchart TD
  A[Pick the first step whose transaction is not blocked] --> B{Lock available?}
  B -- no --> W[Join the queue]
  W --> D{Loop in the wait-for graph?}
  D -- yes --> V[Roll back the youngest, look again]
  D -- no --> E
  B -- yes --> C{Repeatable read on PostgreSQL, and the row changed after the snapshot?}
  C -- yes --> X[Roll back]
  C -- no --> G[Run the step and check for anomalies]
  V --> E[New state]
  X --> E
  G --> E
```

A blocked step stays in `todo`. The scheduler skips blocked transactions, so when one wakes up its step is simply first in line again. There is no separate resume logic.

## Which version a read gets

Go from newest to oldest and take the first version that passes:

1. Written by a transaction that rolled back: skip.
2. Written by me: take it.
3. `READ UNCOMMITTED`: take it.
4. Not committed: skip.
5. `REPEATABLE READ` and committed after my snapshot: skip.
6. Otherwise: take it.

Rolling back needs no undo. The transaction is marked as aborted and its versions stop being visible.

## PostgreSQL or MySQL

Both keep versions and take locks, so there is one engine. The state knows whose rules apply (`db`), and `scheduler.ts` asks in five places: when the snapshot is taken, whether a write over a newer row is refused, what a locking read shows, whether an update that finds too little waits first, and whether it lets go of the row afterwards. [The comparison](REAL-DATABASES.md) lists what that means in practice.

## Locks

`blockers(state, request)` lists the transactions that stand in the way of a request. An empty list means the lock is granted. The same list gives the edges of the wait-for graph.

- Requests queue in order, so a waiting writer is not overtaken by new readers.
- A transaction that already holds a lock on the row skips the queue when it upgrades. Without this, it could deadlock with someone waiting behind it.
- Range reads lock a pattern such as `orders:*`, which also covers rows that do not exist yet.
- After a deadlock victim is rolled back, the search runs again, because one wait can close two loops.

## Spotting anomalies

Every read records which version it got.

| Anomaly | Checked on | Condition |
| --- | --- | --- |
| Dirty read | read | the version is uncommitted and someone else's |
| Non-repeatable read | read | an earlier read of this row got another version |
| Phantom read | range read | the same search matched other rows before, ignoring rows changed by the reader |
| Lost update | write | the newest version is not the one this transaction read |
| Write skew | commit | two committed transactions wrote different rows and each missed the other's write |
| Deadlock | wait | the wait-for graph has a loop |

The write skew check treats a range read as covering the whole group, so it can flag a pair whose changes were outside the filter.

## Trying every order

A race only shows up in some orders. `tryOrders` runs every way of mixing the transactions, up to 1,000, and samples evenly with a fixed seed beyond that.

`judge` answers the question on the right of the screen: how many of those orders go bad, whether the edited steps still do the same job (run one at a time, they have to leave the same data as the original steps), and whether a weaker level would already be enough.

## From state to picture

The engine knows nothing about ATMs or doctors. Three small modules sit between it and the screen, and none of them draws anything:

- `cast.ts` gives each scenario its characters and everyday words.
- `tell.ts` turns the last event into one sentence.
- `scene.ts` turns a state into actors, data cards and the lines between them.

`Wires.tsx` measures where the browser put the cards and draws the lines between them, so the same picture works side by side on a wide screen and stacked on a phone.

A test runs every scenario at every level and fails if any sentence contains database jargon.

## Scenarios people make

A scenario from the playground is plain data (`mine.ts`): people, things, steps and a rule. It is checked field by field when it comes from storage or a link, because neither can be trusted.

```mermaid
flowchart LR
  M[mine.ts: plain data] --> C[compile.ts]
  C --> SC[Scenario for the engine]
  C --> W[Words and icons for the picture]
  C --> O[A first order that goes wrong]
  M --> F[smarter.ts: three ways to rewrite the steps]
  F --> J[judge: keep the first that holds in every order]
```

- Names become table names (`Seats left` is `seats_left`), avoiding words SQL keeps for itself.
- `problemsIn` lists what is missing, in words, with the exact step it belongs to. Half-finished scenarios still get a picture.
- `breaksOneAtATime` runs people one after another. If the rule breaks even then, the steps or the rule are wrong, not the timing.
- Two people with six steps each have 12,870 timings, so `runToEnd` keeps one state instead of the whole history. Above 1,000 timings a fixed random sample is used, and the screen says so.

## Lists

A list such as Orders is a group of rows: `orders:1`, `orders:2`. Counting is a range read, and adding writes a row that was not there before.

A row that does not exist cannot be locked, so two people can both count 2 and both add a third. The usual way out is a lock on something that does exist. Every list therefore has one extra row, `orders_key`. On screen it is the key to the list: whoever has it may count and add, and everyone else who wants it waits. It only works if everybody asks for the key, exactly as in a real database.

## How it is tested

- Unit tests for versions, locks, the graph, the scheduler and the detector.
- A matrix of all 6 scenarios at all 4 levels.
- 2,000 random schedules at `SERIALIZABLE`. Each result must equal some one-at-a-time order, which is the definition of serializable.
- 2,000 random schedules at `REPEATABLE READ`. None may show a dirty read, non-repeatable read, phantom or lost update.
- Random clicking in the maker: whatever comes out must still save, draw, read as sentences and export.
- Every timing played on a real PostgreSQL and a real MySQL too, see [the comparison](REAL-DATABASES.md). Run by hand, because it needs a database.
- Browser tests on desktop and phone sizes, including one that builds a movie booking from nothing.

## Share links

The link holds the story id or the whole scenario somebody made, plus the database, level and steps, after the `#`, which browsers do not send to a server. Links are treated as untrusted. Each step is rebuilt from known fields, and anything unexpected opens the default lab with a notice.
