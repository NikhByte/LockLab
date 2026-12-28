# Build plan

LockLab runs two to four database transactions side by side, one step at a time. You see which row version each one reads, who is waiting for whom, and which rule breaks. Then you change the isolation level or rewrite the steps and see it fixed.

Everything runs in the browser. There is no backend and no login.

## Rules for the whole project

1. The engine in `src/engine` never imports React, never reads the clock and never uses unseeded randomness.
2. `step(state)` returns a new state and leaves the old one alone. Stepping back is just showing an earlier state.
3. Components show things. They never decide who gets a lock or which version is visible.
4. Every commit builds, lints and passes its tests.

## How the engine works

A state holds everything about the database at one moment:

| Field | Meaning |
| --- | --- |
| `level` | isolation level for this run |
| `todo` | steps that have not run yet |
| `versions` | every version of every row, oldest first |
| `txs` | each transaction and its status |
| `held`, `queue` | locks people have, and locks people wait for |
| `reads` | which version each read got back |
| `commitSeq` | counter that goes up on every commit |
| `events` | what happened so far, in sentences |

One call to `step` does this:

1. Pick the first step whose transaction is not blocked.
2. On `REPEATABLE READ`, take the snapshot if there is none yet.
3. Get the lock, or join the queue and look for a deadlock.
4. On `REPEATABLE READ`, roll back if someone changed the row after the snapshot.
5. Run the step, check whether a bug just happened, and write the event.

### Locks per level

| Operation | `SERIALIZABLE` | Other levels |
| --- | --- | --- |
| Read | S on the row | none |
| Range read | S on the pattern, such as `orders:*` | none |
| Write, increment, `FOR UPDATE` | X on the row | X on the row |

Locks are held until commit or rollback.

### Expected results

| Scenario | READ UNCOMMITTED | READ COMMITTED | REPEATABLE READ | SERIALIZABLE |
| --- | --- | --- | --- | --- |
| Dirty read | breaks | safe | safe | safe |
| Non-repeatable read | breaks | breaks | safe | safe |
| Phantom read | breaks | breaks | safe | safe |
| Lost update | breaks | breaks | safe, T2 rolled back | safe, T2 rolled back |
| Write skew | breaks | breaks | breaks | safe, T2 rolled back |
| Deadlock | T2 rolled back | T2 rolled back | T2 rolled back | T2 rolled back |

## Phases

### Phase 1: engine core

- [x] Types for operations, versions, locks and state
- [x] Row versions and the visibility rule
- [x] S and X locks with a fair queue, lock upgrades and pattern locks
- [x] Wait-for graph and cycle search
- [x] Scheduler with `step` and `runAll`

Done when each file has its own tests.

### Phase 2: bugs and scenarios

- [x] Detector for dirty read, non-repeatable read, phantom, lost update and write skew
- [x] Six scenarios, each with a rule that must hold at the end
- [x] Matrix test: 6 scenarios at 4 levels
- [x] Random schedules: `SERIALIZABLE` must always match some one-at-a-time order
- [x] Try every order of the same steps and count how many break the rule

Done when the table above is reproduced by tests.

### Phase 3: playback

- [x] Store with the full history and a cursor
- [x] Scenario list, level picker, playback controls
- [x] Timeline with one lane per transaction, shown as SQL
- [x] Story feed that explains each step
- [x] Rule banner

Done when the double spend can be played forwards and backwards at every level.

### Phase 4: inspectors

- [x] Version chain per row, with who sees which version
- [x] Lock table and queue
- [x] Wait-for graph, with deadlock loops highlighted

Done when a deadlock is easy to follow without reading the story feed.

### Phase 5: change things

- [x] Add, edit, move and delete steps
- [x] Two challenges per scenario: change the level, or rewrite the steps
- [x] A fix only counts if the rule holds in every order, not just the one on screen
- [x] Share links with strict checking of whatever is in the URL

Done when a shared link opens the same lab in a fresh browser, and a broken link is harmless.

### Phase 6: polish

- [x] Phone layout, dark mode, keyboard shortcuts, reduced motion
- [x] Browser tests
- [x] CI for lint, types, unit tests, build and browser tests
- [x] README and architecture notes

### Phase 7: a clearer screen

The first version showed everything at once and expected people to know the words already. This phase makes the picture the main thing.

- [x] Plain words for every step, with a test that fails on jargon
- [x] One big diagram: who is acting, the data between them, what moves, who holds a lock, who waits
- [x] A small timeline with one lane per actor
- [x] One panel for protection, with the result over every possible timing
- [x] SQL, locks, row versions and step editing tucked under one button

Done when someone who has never heard of isolation levels can say what went wrong and what fixed it.

### Phase 8: my playground

The six stories teach. The playground lets people test their own case: a seat booking, a coupon, a wallet, an approval. They describe it in plain words, and the same engine and the same picture run it.

A scenario has four parts:

| Part | What you decide | Example |
| --- | --- | --- |
| People | two to four names | Rahul, Priya |
| Data | up to five things, each a number, money, yes/no or a list, with a starting value | Seats left: 1, Tickets sold: 0 |
| Steps | what each one does, in order | look at Seats left, take 1 if there was at least 1 |
| Rule | what must be true at the end | Seats left + Tickets sold is exactly 1 |

The steps people can pick:

- Look at something, or look and lock it
- Take or add an amount, either using the number seen earlier or in one go
- Set something to a value
- Write down what was seen somewhere else
- Finish, or give up

Build order:

- [x] Engine: run to the end without keeping every state, so thousands of timings stay fast
- [x] Engine: an add or take can depend on an earlier check
- [x] Describe a scenario as plain data, check it strictly, and explain what is missing in one sentence
- [x] Turn it into something the engine can run, with words and a picture
- [x] Start on a timing that goes wrong, and say so when the rule breaks even one at a time
- [x] Find a fix by itself: change in one go, lock while looking, or lock everything in the same order
- [x] Templates to start from
- [x] Maker panel beside the live picture: people, data, steps, rule, undo
- [x] Save in this browser, copy a link, copy as SQL
- [x] Browser tests that build a scenario from nothing

Added later: lists that can be counted and added to, and a fourth person. Three people with six steps each already have millions of timings, so those are sampled.

Done when someone can test the last seat in a cinema without reading anything first.

### Later

- [x] Compare results with a real PostgreSQL and [write them up](REAL-DATABASES.md)
- [x] Deploy
- [x] Record a [short demo](../video)
- [x] MySQL mode, compared with a real one

## Differences from PostgreSQL, on purpose

- `READ UNCOMMITTED` shows dirty reads. PostgreSQL treats it as `READ COMMITTED`.
- `SERIALIZABLE` uses locks (strict two-phase locking). PostgreSQL uses serializable snapshot isolation, so it reports a serialization failure where LockLab shows a deadlock.
- The youngest transaction in a deadlock is rolled back. PostgreSQL does not promise which one it picks.
