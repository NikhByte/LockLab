import pg from 'pg';
import type { Scenario } from '../src/engine/scenarios.ts';
import { passes, TX_IDS, type Level, type Op, type Step, type TxId } from '../src/engine/types.ts';
import { place, toSql } from '../src/lib/sql.ts';

// Plays one timing on a real PostgreSQL: one connection per person, plus one that only watches who is stuck.

const LEVEL: Record<Level, string> = {
  READ_UNCOMMITTED: 'READ UNCOMMITTED', READ_COMMITTED: 'READ COMMITTED', REPEATABLE_READ: 'REPEATABLE READ', SERIALIZABLE: 'SERIALIZABLE',
};
const GAVE_UP: Record<string, string> = { '40001': 'conflict', '40P01': 'deadlock' };

export type Result = { rows: Record<string, number>; cancelled: Partial<Record<TxId, string>> };
type Reply = { result: pg.QueryResult } | { code: string };
type Pending = { op: Op; reply: Promise<Reply>; done: Reply | null };

const keysIn = (sc: Scenario, steps: Step[]) =>
  [...new Set([...Object.keys(sc.rows), ...steps.flatMap(({ op }) => ('key' in op ? [op.key] : []))])];

export class PgLab {
  private people: { client: pg.Client; pid: number }[] = [];
  private watcher: pg.Client;
  private connect: () => pg.Client;

  constructor(connect: () => pg.Client) {
    this.connect = connect;
    this.watcher = connect();
    this.watcher.on('error', () => undefined);
  }

  async open(): Promise<void> {
    await this.watcher.connect();
    for (const _ of TX_IDS) {
      const client = this.connect();
      client.on('error', () => undefined);   // cleaning up after a failure closes it from the other side
      await client.connect();
      // notice deadlocks quickly instead of after a second. Needs an admin login, and is only about speed.
      await client.query("SET deadlock_timeout = '10ms'").catch(() => undefined);
      this.people.push({ client, pid: (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid });
    }
  }

  async close(): Promise<void> {
    await Promise.all([this.watcher, ...this.people.map((p) => p.client)].map((c) => c.end()));
  }

  // Tables with a real primary key, made from the names the scenario uses.
  async setUp(sc: Scenario, steps: Step[]): Promise<void> {
    // a list may still be empty when somebody counts it
    const lists = steps.flatMap(({ op }) => ('prefix' in op ? [`${op.prefix}1`] : []));
    const places = [...lists, ...keysIn(sc, steps)].map((key) => place(sc, key));
    const tables = new Map(places.map((p) => [p.table, p]));
    await this.watcher.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    for (const { table, idColumn, column, id } of tables.values()) {
      await this.watcher.query(`CREATE TABLE ${table} (${idColumn} ${/^\d+$/.test(id) ? 'int' : 'text'} PRIMARY KEY, ${column} bigint NOT NULL)`);
    }
  }

  async play(sc: Scenario, order: Step[], level: Level): Promise<Result> {
    const keys = keysIn(sc, order);
    const tables = [...new Set(keys.map((k) => place(sc, k).table))];
    await this.watcher.query([
      ...tables.map((t) => `DELETE FROM ${t}`),
      ...Object.entries(sc.rows).map(([key, value]) => { const p = place(sc, key); return `INSERT INTO ${p.table} (${p.idColumn}, ${p.column}) VALUES (${p.id}, ${value})`; }),
    ].join(';'));

    const cancelled: Result['cancelled'] = {};
    const notes: Record<string, Record<string, number>> = {};
    const waiting = new Map<TxId, Pending>();
    let todo = [...order];
    const person = (tx: TxId) => this.people[TX_IDS.indexOf(tx)]!;

    const isStuck = async (tx: TxId): Promise<boolean> =>
      (await this.watcher.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS stuck', [person(tx).pid])).rows[0].stuck;

    // Done, or really waiting for somebody? Asked twice, because a lock can change hands in between.
    const settle = async (tx: TxId, p: Pending): Promise<boolean> => {
      for (let stuck = 0; ;) {
        await Promise.race([p.reply, new Promise((r) => setImmediate(r))]);
        if (p.done) return true;
        stuck = (await isStuck(tx)) ? stuck + 1 : 0;
        if (p.done) return true;
        if (stuck >= 2) return false;
      }
    };

    const finish = async (tx: TxId, { op, done }: Pending): Promise<void> => {
      waiting.delete(tx);
      if (done && 'code' in done) {
        const why = GAVE_UP[done.code];
        if (!why) throw new Error(`${sc.id}, ${tx} ${op.kind}: unexpected error ${done.code}`);
        cancelled[tx] = why;
        todo = todo.filter((s) => s.tx !== tx);
        await person(tx).client.query('ROLLBACK');
      } else if (done && 'as' in op && op.as) {
        const row = done.result.rows[0] as Record<string, unknown> | undefined;
        (notes[tx] ??= {})[op.as] = op.kind === 'INCREMENT' ? done.result.rowCount ?? 0 : Number(row ? Object.values(row)[0] : 0);
      }
    };

    // Whenever somebody lets go, the others may be able to move, and that may free yet others.
    const letOthersMove = async (): Promise<void> => {
      for (let moved = true; moved;) {
        moved = false;
        for (const [tx, p] of waiting) if (await settle(tx, p)) { await finish(tx, p); moved = true; }
      }
    };

    while (todo.length > 0) {
      const next = todo.find((s) => !waiting.has(s.tx));
      if (!next) {
        // Everyone is waiting for each other. The database notices and cancels one of them.
        await Promise.race([...waiting.values()].map((p) => p.reply));
        await letOthersMove();
        continue;
      }
      todo = todo.filter((s) => s !== next);
      const { tx, op } = next, seen = notes[tx] ?? {};
      if ('onlyIf' in op && op.onlyIf && !passes(op.onlyIf, seen)) continue;   // the app's own check said no

      // a write based on something seen earlier uses that number, however old it is by now
      const ready: Op = op.kind === 'WRITE' && typeof op.value !== 'number' ? { ...op, value: (seen[op.value.note] ?? 0) + op.value.plus } : op;
      const sql = op.kind === 'BEGIN' ? `BEGIN ISOLATION LEVEL ${LEVEL[level]}` : toSql(ready, sc).sql;
      const pending: Pending = { op, done: null, reply: person(tx).client.query(sql).then((result) => ({ result }), (e: { code: string }) => ({ code: e.code })) };
      void pending.reply.then((r) => { pending.done = r; });

      if (await settle(tx, pending)) await finish(tx, pending);
      else waiting.set(tx, pending);
      if (waiting.size > 0) await letOthersMove();
    }

    const rows: Result['rows'] = {};
    for (const key of keys) {
      const p = place(sc, key);
      const found = (await this.watcher.query(`SELECT ${p.column} AS value FROM ${p.table} WHERE ${p.idColumn} = ${p.id}`)).rows[0];
      if (found) rows[key] = Number(found.value);
    }
    return { rows, cancelled };
  }
}
