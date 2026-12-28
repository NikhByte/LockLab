# LockLab

**[Open LockLab](https://nikhbyte.github.io/LockLab/)**

See what goes wrong when two people touch the same data at the same moment. Press Next, watch it break, then fix it.

[![Fifteen seconds of LockLab: two cash machines pay out the same ₹5,000, 240 of 252 timings go wrong, and one level of protection stops it](video/renders/locklab.gif)](video/renders/locklab-wide.mp4)

Watch the whole demo in 80 seconds: [wide](video/renders/locklab-wide.mp4) or [vertical](video/renders/locklab-vertical.mp4).

Six short stories, each one a real database bug: a double spend, a failed payment, a moving price, a surprise order, an empty hospital and two stuck transfers. Every step is told in one plain sentence. No database knowledge needed.

Under the hood it runs a small transaction engine in the browser, with row versions, locks, a lock queue and deadlock detection. The pictures show what that engine really does. No backend, no login.

![The double spend: two cash machines each hand out ₹5,000 from an account that only held ₹5,000](docs/screenshot.png)

## Test your own case

Open **My playground** and describe your situation in plain words:

1. **People**: two to four names. A person can also be a device, an app or a nightly job.
2. **Data**: up to five things, each a number, money, yes/no, or a list such as orders or sign-ups.
3. **Steps**: what each one does, like "look at Seats left", "take 1, only if there was at least 1" or "count the orders of ₹1,000 or more".
4. **Rule**: what must be true at the end, like "Seats left + Tickets sold is exactly 1".

![The last seat: Rahul and Priya both buy the only ticket, and the playground shows how often that happens](docs/playground.png)

The picture follows every change. LockLab runs every possible timing, opens on one that goes wrong, and looks for a fix by itself: change it in one go, lock while looking, take the key to a list before counting, or lock everything in the same order. It also tells you when the rule breaks even if people politely go one at a time, because then no protection can help.

Eight templates are ready to change: the last seat, a one-time coupon, a shared wallet, the last admin, a full class, a free gift, a changing price, and money moving both ways.

Your scenarios are saved in your browser. "Copy link" shares the whole thing, and "Copy as SQL" under the hood gives you the statements to try on a real PostgreSQL or MySQL.

## Run it

Needs Node 24, or Node 22 from version 22.12.

```bash
npm install
npm run dev
```

## What you can do

- Step through a story, forwards and backwards, or let it play.
- See who looks at what, which changes are still a draft, who holds a lock and who has to wait.
- Pick a level of protection and see how many of the possible timings still go wrong. A race often looks fine in one run, so a fix only counts if it works in all of them.
- Switch between the rules of PostgreSQL and MySQL. With their snapshot level, PostgreSQL stops the double spend and MySQL doesn't.
- Switch on smarter steps, the fix you would make in your own code.
- Open "Look under the hood" for the real SQL, the locks, every row version, and an editor to change the steps or add more people.
- Copy a link that opens the same story for someone else.

Keys: left and right arrows step, space plays.

## The words behind the pictures

| On screen | In a database |
| --- | --- |
| ATM 1, Shop, Alice | a transaction |
| Draft, not final yet | written but not committed |
| Finishes | `COMMIT` |
| Gives up, gets cancelled | `ROLLBACK`, serialization failure |
| No protection | `READ UNCOMMITTED` |
| Basic protection | `READ COMMITTED` |
| Snapshot protection | `REPEATABLE READ` |
| Full protection | `SERIALIZABLE` |
| Every possible timing | every way to interleave the steps |

## What happens at each level

With the rules of PostgreSQL:

| Scenario | Read uncommitted | Read committed | Repeatable read | Serializable |
| --- | --- | --- | --- | --- |
| Dirty read | breaks | safe | safe | safe |
| Non-repeatable read | breaks | breaks | safe | safe |
| Phantom read | breaks | breaks | safe | safe |
| Lost update | breaks | breaks | safe, one rolled back | safe, one rolled back |
| Write skew | breaks | breaks | breaks | safe, one rolled back |
| Deadlock | one rolled back | one rolled back | one rolled back | one rolled back |

With the rules of MySQL one cell changes: a lost update still breaks at repeatable read, its usual level.

This is checked by the tests. LockLab does not retry a transaction that was rolled back. A real app would run it again.

## Is it like a real database?

Yes, and it's checked. `npm run compare` plays every timing of every scenario on a real PostgreSQL or MySQL as well, with one connection per person. [The full results](docs/REAL-DATABASES.md) cover 44,964 timings on each, and show where the two databases differ from each other.

What is still different from the real ones:

- In a deadlock, LockLab cancels the youngest transaction. The real ones may pick somebody else.
- With three or more people waiting for one row, PostgreSQL sometimes lets a latecomer go first.
- `READ UNCOMMITTED` shows dirty reads here. PostgreSQL uses `READ COMMITTED` instead.
- `SERIALIZABLE` makes people wait here, as MySQL does. PostgreSQL cancels someone more often, so your app has to try again.

## Tests

```bash
npm test
npm run test:e2e
npm run compare   # needs a PostgreSQL or MySQL, see docs/REAL-DATABASES.md
```

The browser tests use the Chrome installed on your machine.

## Code

- `src/engine`: the transaction engine, with no React in it
- `src/store`: the list of states and the cursor
- `src/lib`: the words for each story, the picture as data, SQL text, step editing, share links
- `src/components`: the interface
- `video`: the demo video, made with Remotion from the same engine

[How it works](docs/ARCHITECTURE.md) explains the engine in more detail.
