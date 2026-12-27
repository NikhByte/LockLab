# How LockLab works

## The one rule

`step(state)` returns a new state. It never changes the old one, reads the clock, or uses unseeded randomness.

`runAll` calls `step` until nothing is left and keeps every state. The screen shows one state from that list, so stepping back is only moving a number.

```mermaid
flowchart LR
  S[Scenario and steps] --> R[runAll]
  L[Isolation level] --> R
  R --> H[List of states]
  H --> C[Cursor]
  C --> UI[Timeline, versions, locks, graph, story]
```

## One step

```mermaid
flowchart TD
  A[Pick the first step whose transaction is not blocked] --> B{Lock available?}
  B -- no --> W[Join the queue]
  W --> D{Loop in the wait-for graph?}
  D -- yes --> V[Roll back the youngest, look again]
  D -- no --> E
  B -- yes --> C{Repeatable read, and the row changed after the snapshot?}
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

A challenge is solved only if the rule holds in every order tried. The new steps must also do the same job: run one at a time, they have to leave the same data as the original steps.

## How it is tested

- Unit tests for versions, locks, the graph, the scheduler and the detector.
- A matrix of all 6 scenarios at all 4 levels.
- 2,000 random schedules at `SERIALIZABLE`. Each result must equal some one-at-a-time order, which is the definition of serializable.
- 2,000 random schedules at `REPEATABLE READ`. None may show a dirty read, non-repeatable read, phantom or lost update.
- Browser tests on desktop and phone sizes.

## Share links

The link holds the scenario id, level and steps after the `#`, which browsers do not send to a server. Links are treated as untrusted. Each step is rebuilt from known fields, and anything unexpected opens the default lab with a notice.
