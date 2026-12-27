# LockLab

Run two database transactions side by side, one step at a time, and watch them collide. Then change the isolation level or rewrite the steps, and see if your fix really holds.

It runs a small transaction engine in the browser: row versions, locks, a lock queue and deadlock detection. Nothing on screen is a scripted animation. No backend, no login.

![The empty hospital scenario at repeatable read: both doctors went home and the rule is broken](docs/screenshot.png)

## Run it

Needs Node 24, or Node 22 from version 22.12.

```bash
npm install
npm run dev
```

## What you can do

- Play six classic bugs forwards and backwards: dirty read, non-repeatable read, phantom read, lost update, write skew and deadlock.
- Switch between the four isolation levels and compare endings.
- See which version of a row each transaction sees, who holds which lock, and who waits for whom.
- Edit the steps, undo, or add a third transaction.
- Try every order of the steps. A race condition often looks fine in one run, so a fix only counts if it holds in all of them.
- Copy a link that opens the same lab for someone else.

The playback panel always shows what just happened and whether the rule still holds. On phones, the locks and row versions are one tap away.

Keys: left and right arrows step, space plays.

## What happens at each level

| Scenario | Read uncommitted | Read committed | Repeatable read | Serializable |
| --- | --- | --- | --- | --- |
| Dirty read | breaks | safe | safe | safe |
| Non-repeatable read | breaks | breaks | safe | safe |
| Phantom read | breaks | breaks | safe | safe |
| Lost update | breaks | breaks | safe, one rolled back | safe, one rolled back |
| Write skew | breaks | breaks | breaks | safe, one rolled back |
| Deadlock | one rolled back | one rolled back | one rolled back | one rolled back |

This table is checked by the tests. LockLab does not retry a transaction that was rolled back. A real app would run it again.

## Where it differs from PostgreSQL

- LockLab's `READ UNCOMMITTED` shows dirty reads. PostgreSQL treats that level as `READ COMMITTED`.
- LockLab's `SERIALIZABLE` uses locks and waiting. PostgreSQL uses serializable snapshot isolation, so it reports a serialization failure where LockLab shows a deadlock.
- LockLab rolls back the youngest transaction in a deadlock. PostgreSQL does not promise which one it picks.

These points come from the PostgreSQL documentation. A side-by-side run against a real server is still on the [plan](docs/PLAN.md).

## Tests

```bash
npm test
npm run test:e2e
```

The browser tests use the Chrome installed on your machine.

## Code

- `src/engine`: the transaction engine, with no React in it
- `src/store`: the list of states and the cursor
- `src/lib`: SQL text, step editing, share links
- `src/components`: the interface

[How it works](docs/ARCHITECTURE.md) explains the engine in more detail.
