# LockLab next to a real PostgreSQL

LockLab is a small engine written from scratch, so the fair question is whether it behaves like the real thing. This page answers it by running the same steps on both.

## How it was compared

`npm run compare` takes every scenario, every level and every possible timing, and plays each one twice: once in LockLab, and once on a real PostgreSQL with one connection per person. It waits for each statement to finish, or asks the database who is blocked by whom. Then it compares the final numbers and who got cancelled.

The run below used PostgreSQL 19.0 and 25,060 timings: the 6 stories, the 6 templates, the smarter version of each, three people at once, and 29 scenarios made by random clicking. Above 1,000 timings a fixed random sample is used, and 60 for each random scenario.

## Results

| Level | Timings | Same ending | Same except who loses a deadlock | Different |
| --- | --- | --- | --- | --- |
| `READ COMMITTED` | 6,265 | 6,220 | 45 | 0 |
| `REPEATABLE READ` | 6,265 | 6,220 | 45 | 0 |

How many timings go wrong, LockLab / PostgreSQL:

| Scenario | Timings | READ COMMITTED | REPEATABLE READ | SERIALIZABLE |
| --- | --- | --- | --- | --- |
| The double spend | 252 | 240 / 240 | 0 / 0 | 0 / 0 |
| The failed payment | 35 | 0 / 0 | 0 / 0 | 0 / 0 |
| The moving price | 84 | 6 / 6 | 0 / 0 | 0 / 0 |
| The surprise order | 84 | 6 / 6 | 0 / 0 | 0 / 0 |
| The empty hospital | 70 | 60 / 60 | 60 / 60 | 0 / 0 |
| The stuck transfers | 70 | 36 / 36 | 60 / 60 | 36 / 60 |
| The last seat (template) | 252 | 240 / 240 | 0 / 0 | 0 / 0 |
| The one-time coupon (template) | 252 | 240 / 240 | 0 / 0 | 0 / 0 |
| The shared wallet (template) | 252 | 240 / 240 | 0 / 0 | 0 / 0 |
| The last admin (template) | 70 | 60 / 60 | 60 / 60 | 0 / 0 |
| The changing price (template) | 84 | 16 / 16 | 0 / 0 | 0 / 0 |
| Money both ways (template) | 70 | 36 / 36 | 60 / 60 | 36 / 60 |

For the stuck transfers and money both ways, going wrong means that somebody gets cancelled.

## Where they differ

**Who loses a deadlock.** Both cancel one person to break the loop. LockLab always picks the youngest transaction. PostgreSQL cancels whoever notices the loop first, which depends on timing, so this count changes a little from run to run.

**`READ UNCOMMITTED`.** PostgreSQL has no such level and runs `READ COMMITTED` instead. In all 6,265 timings it ended like LockLab's `READ COMMITTED`, again apart from who loses a deadlock (40 times). LockLab keeps the level because dirty reads are worth seeing.

**`SERIALIZABLE`.** The promise is the same: the result always equals people going one at a time in some order. All 12,530 endings, on both sides, passed that check. The way there is different. LockLab takes locks and lets people wait. PostgreSQL lets everyone go on and cancels somebody when it sees a problem, so it cancels more often. In the double spend it cancelled someone in 120 timings where LockLab didn't.

The practical advice: with `SERIALIZABLE` or `REPEATABLE READ` on PostgreSQL, always be ready to run the transaction again.

## Run it yourself

Any PostgreSQL will do. The tool makes its own databases, called `locklab_compare_1` and up, and removes them afterwards.

```bash
DATABASE_URL=postgres://user:password@localhost:5432/postgres npm run compare
```

An admin login makes it much faster, because it can then ask PostgreSQL to notice deadlocks after 10 ms instead of a second. The command fails if LockLab ever stops behaving as described here.

To check that it can find mistakes at all, five bugs were planted in a copy of the engine, one at a time. Each one made the comparison fail.
