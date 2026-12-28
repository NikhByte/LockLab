# LockLab next to a real PostgreSQL and a real MySQL

LockLab is a small engine written from scratch, so the fair question is whether it behaves like the real thing. This page answers it by running the same steps on both.

## How it was compared

`npm run compare` takes every scenario, every level and every possible timing, and plays each one twice: once in LockLab, and once on a real database with one connection per person. It waits for each statement to finish, or asks the database who is blocked by whom. Then it compares the final numbers and who got cancelled.

The runs below used PostgreSQL 19.0 and MySQL 8.4.13, with 44,964 timings each: the 6 stories, the 8 templates, the smarter version of each, three and four people at once, 4 corner cases and 35 scenarios made by random clicking. Above 1,000 timings a fixed random sample is used, and 60 for each random scenario.

## Results

| Database | Level | Timings | Same ending | Another one loses the deadlock | Somebody jumps the line | Unexplained |
| --- | --- | --- | --- | --- | --- | --- |
| PostgreSQL | `READ COMMITTED` | 11,241 | 10,817 | 418 | 6 | 0 |
| PostgreSQL | `REPEATABLE READ` | 11,241 | 10,884 | 334 | 23 | 0 |
| MySQL | `READ UNCOMMITTED` | 11,241 | 10,905 | 336 | 0 | 0 |
| MySQL | `READ COMMITTED` | 11,241 | 10,898 | 343 | 0 | 0 |
| MySQL | `REPEATABLE READ` | 11,241 | 10,867 | 374 | 0 | 0 |

With `SERIALIZABLE` the promise is another one: every ending has to equal people going one at a time in some order. All 22,482 endings passed on each database, in LockLab as well as on the real one.

How many timings go wrong, LockLab / the real one:

| Scenario | Timings | PostgreSQL `READ COMMITTED` | PostgreSQL `REPEATABLE READ` | PostgreSQL `SERIALIZABLE` | MySQL `READ COMMITTED` | MySQL `REPEATABLE READ` | MySQL `SERIALIZABLE` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The double spend | 252 | 240 / 240 | 0 / 0 | 0 / 0 | 240 / 240 | 240 / 240 | 0 / 0 |
| The failed payment | 35 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| The moving price | 84 | 6 / 6 | 0 / 0 | 0 / 0 | 6 / 6 | 0 / 0 | 0 / 0 |
| The surprise order | 84 | 6 / 6 | 0 / 0 | 0 / 0 | 6 / 6 | 0 / 0 | 0 / 0 |
| The empty hospital | 70 | 60 / 60 | 60 / 60 | 0 / 0 | 60 / 60 | 60 / 60 | 0 / 0 |
| The stuck transfers | 70 | 36 / 36 | 60 / 60 | 36 / 60 | 36 / 36 | 36 / 36 | 36 / 36 |
| The last seat | 252 | 240 / 240 | 0 / 0 | 0 / 0 | 240 / 240 | 240 / 240 | 0 / 0 |
| The one-time coupon | 252 | 240 / 240 | 0 / 0 | 0 / 0 | 240 / 240 | 240 / 240 | 0 / 0 |
| The shared wallet | 252 | 240 / 240 | 0 / 0 | 0 / 0 | 240 / 240 | 240 / 240 | 0 / 0 |
| The last admin | 70 | 60 / 60 | 60 / 60 | 0 / 0 | 60 / 60 | 60 / 60 | 0 / 0 |
| The full class | 70 | 60 / 60 | 60 / 60 | 0 / 0 | 60 / 60 | 60 / 60 | 0 / 0 |
| The free gift | 252 | 240 / 240 | 0 / 0 | 0 / 0 | 240 / 240 | 240 / 240 | 0 / 0 |
| The changing price | 84 | 16 / 16 | 0 / 0 | 0 / 0 | 16 / 16 | 0 / 0 | 0 / 0 |
| Money both ways | 70 | 36 / 36 | 60 / 60 | 36 / 60 | 36 / 36 | 36 / 36 | 36 / 36 |
| The last seat, three people | 1,000 | 987 / 987 | 0 / 0 | 0 / 0 | 987 / 987 | 987 / 987 | 0 / 0 |
| The last seat, four people | 1,000 | 994 / 994 | 0 / 0 | 0 / 0 | 994 / 994 | 994 / 994 | 0 / 0 |

For the stuck transfers and money both ways, going wrong means that somebody gets cancelled.

## PostgreSQL and MySQL are not the same

The most useful line in that table is the double spend at `REPEATABLE READ`: 0 timings go wrong on PostgreSQL, 240 of 252 on MySQL. The level has the same name and does something else.

| | PostgreSQL | MySQL |
| --- | --- | --- |
| Usual level | `READ COMMITTED` | `REPEATABLE READ` |
| `READ UNCOMMITTED` | does not exist, you get `READ COMMITTED` | shows changes that are not final |
| `REPEATABLE READ`, and the row changed after your snapshot | your write is refused and you have to try again | your write goes through, on top of the newest row |
| When the snapshot is taken | at the first statement | at the first plain `SELECT` |
| What `SELECT ... FOR UPDATE` shows then | the snapshot, or an error if the row changed | the newest row, even if a plain `SELECT` shows an older one |
| `UPDATE ... WHERE value >= 1`, while somebody else is raising it from 0 | changes nothing and waits for nobody | waits, then sees the new value |
| The same, and the value turns out too low | no lock, unless it had to wait | up to `READ COMMITTED` no lock, unless it had to wait |
| `SERIALIZABLE` | lets everyone go on, and cancels somebody when it sees a problem | locks everything you read, and lets others wait |

LockLab follows the rules of the one you pick. That a row stays locked after waiting for nothing was only found by this comparison.

## Where LockLab still differs

**Who loses a deadlock.** All of them cancel one person to break the loop. LockLab picks the youngest transaction. PostgreSQL cancels whoever notices the loop first, which depends on timing. MySQL tries to pick the one that changed the least.

**Jumping the line.** LockLab serves people who wait for a row in the order they came. On PostgreSQL, with three or more people, somebody who comes later sometimes gets the row first. The comparison only accepts this if the ending equals another LockLab timing in which one person was a bit later. These counts, and those for deadlocks, change a little from run to run.

**`READ UNCOMMITTED` on PostgreSQL.** LockLab shows dirty reads there anyway, because they are worth seeing, and says that PostgreSQL uses `READ COMMITTED` instead.

**`SERIALIZABLE` on PostgreSQL.** LockLab always takes locks and lets people wait, like MySQL. PostgreSQL cancels more often. In the double spend it cancelled someone in 120 timings where LockLab didn't.

The practical advice: with `SERIALIZABLE`, or with `REPEATABLE READ` on PostgreSQL, always be ready to run the transaction again. And on MySQL, do not count on `REPEATABLE READ` to protect a number you read earlier and write back.

## Run it yourself

Any PostgreSQL or MySQL 8 will do. The tool makes its own databases, called `locklab_compare_1` and up, and removes them afterwards.

```bash
DATABASE_URL=postgres://user:password@localhost:5432/postgres npm run compare
DATABASE_URL=mysql://user:password@localhost:3306 npm run compare
```

Use an admin login. MySQL needs it to see who is waiting for whom, and PostgreSQL to notice deadlocks after 10 ms instead of a second. The command fails if LockLab ever stops behaving as described here.

To check that it can find mistakes at all, twelve bugs were planted in copies of the engine, one at a time. Four of them slipped through at first. That is why the corner cases are there, and with them every one is caught.
