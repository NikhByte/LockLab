import type { Connection, ConnectionOptions, ResultSetHeader } from 'mysql2/promise';
import mysql from 'mysql2/promise';
import pg from 'pg';
import type { Scenario } from '../src/engine/scenarios.ts';
import { passes, TX_IDS, type Db, type Level, type Op, type Step, type TxId } from '../src/engine/types.ts';
import { place, toSql } from '../src/lib/sql.ts';

// Plays one timing on a real database: one connection per person, plus one that only watches who is stuck.

const LEVEL: Record<Level, string> = {
  READ_UNCOMMITTED: 'READ UNCOMMITTED', READ_COMMITTED: 'READ COMMITTED', REPEATABLE_READ: 'REPEATABLE READ', SERIALIZABLE: 'SERIALIZABLE',
};

export type Result = { rows: Record<string, number>; cancelled: Partial<Record<TxId, string>> };
type Answer = { first: number; changed: number };   // the first number of the first row, and how many rows were changed
type Reply = { answer: Answer } | { code: string };
type Pending = { op: Op; reply: Promise<Reply>; done: Reply | null };

const keysIn = (sc: Scenario, steps: Step[]) =>
  [...new Set([...Object.keys(sc.rows), ...steps.flatMap(({ op }) => ('key' in op ? [op.key] : []))])];
const firstOf = (row: object | undefined): number => Number(row ? Object.values(row)[0] : 0);

export abstract class Lab {
  abstract readonly db: Db;
  abstract open(): Promise<void>;
  abstract close(): Promise<void>;
  protected abstract gaveUp: Record<string, string>;            // error code -> why somebody was cancelled
  protected abstract watch(sql: string): Promise<object[]>;     // on the connection that only watches
  protected abstract send(tx: TxId, sql: string): Promise<Answer>;
  protected abstract isStuck(tx: TxId): Promise<boolean>;
  protected abstract begin(level: Level): string;
  protected abstract clean(tables: string[]): string[];
  protected abstract startOver(): Promise<void>;

  // Tables with a real primary key, made from the names the scenario uses.
  async setUp(sc: Scenario, steps: Step[]): Promise<void> {
    // a list may still be empty when somebody counts it
    const lists = steps.flatMap(({ op }) => ('prefix' in op ? [`${op.prefix}1`] : []));
    const places = [...lists, ...keysIn(sc, steps)].map((key) => place(sc, key));
    const tables = new Map(places.map((p) => [p.table, p]));
    await this.startOver();
    for (const { table, idColumn, column, id } of tables.values()) {
      await this.watch(`CREATE TABLE ${table} (${idColumn} ${/^\d+$/.test(id) ? 'int' : 'varchar(40)'} PRIMARY KEY, ${column} bigint NOT NULL)`);
    }
  }

  async play(sc: Scenario, order: Step[], level: Level): Promise<Result> {
    const keys = keysIn(sc, order);
    const tables = [...new Set(keys.map((k) => place(sc, k).table))];
    await this.watch([
      ...this.clean(tables),
      ...Object.entries(sc.rows).map(([key, value]) => { const p = place(sc, key); return `INSERT INTO ${p.table} (${p.idColumn}, ${p.column}) VALUES (${p.id}, ${value})`; }),
    ].join(';'));

    const cancelled: Result['cancelled'] = {};
    const notes: Record<string, Record<string, number>> = {};
    const waiting = new Map<TxId, Pending>();
    let todo = [...order];

    // Done, or really waiting for somebody? Asked twice, because a lock can change hands in between.
    const settle = async (tx: TxId, p: Pending): Promise<boolean> => {
      for (let stuck = 0; ;) {
        await Promise.race([p.reply, new Promise((r) => setImmediate(r))]);
        if (p.done) return true;
        stuck = (await this.isStuck(tx)) ? stuck + 1 : 0;
        if (p.done) return true;
        if (stuck >= 2) return false;
      }
    };

    const finish = async (tx: TxId, { op, done }: Pending): Promise<void> => {
      waiting.delete(tx);
      if (done && 'code' in done) {
        const why = this.gaveUp[done.code];
        if (!why) throw new Error(`${sc.id}, ${tx} ${op.kind}: unexpected error ${done.code}`);
        cancelled[tx] = why;
        todo = todo.filter((s) => s.tx !== tx);
        await this.send(tx, 'ROLLBACK');
      } else if (done && 'as' in op && op.as) {
        (notes[tx] ??= {})[op.as] = op.kind === 'INCREMENT' ? done.answer.changed : done.answer.first;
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
      const sql = op.kind === 'BEGIN' ? this.begin(level) : toSql(ready, sc).sql;
      const pending: Pending = { op, done: null, reply: this.send(tx, sql).then((answer) => ({ answer }), (e: { code: string }) => ({ code: e.code })) };
      void pending.reply.then((r) => { pending.done = r; });

      if (await settle(tx, pending)) await finish(tx, pending);
      else waiting.set(tx, pending);
      if (waiting.size > 0) await letOthersMove();
    }

    const rows: Result['rows'] = {};
    for (const key of keys) {
      const p = place(sc, key);
      const [found] = await this.watch(`SELECT ${p.column} FROM ${p.table} WHERE ${p.idColumn} = ${p.id}`);
      if (found) rows[key] = firstOf(found);
    }
    return { rows, cancelled };
  }
}

export class PgLab extends Lab {
  readonly db = 'postgres';
  protected gaveUp = { '40001': 'conflict', '40P01': 'deadlock' };
  private people: { client: pg.Client; pid: number }[] = [];
  private watcher: pg.Client;
  private connect: () => pg.Client;

  constructor(connect: () => pg.Client) {
    super();
    this.connect = () => { const client = connect(); client.on('error', () => undefined); return client; };   // cleaning up after a failure closes it from the other side
    this.watcher = this.connect();
  }

  async open(): Promise<void> {
    await this.watcher.connect();
    for (const _ of TX_IDS) {
      const client = this.connect();
      await client.connect();
      // notice deadlocks quickly instead of after a second. Needs an admin login, and is only about speed.
      await client.query("SET deadlock_timeout = '10ms'").catch(() => undefined);
      this.people.push({ client, pid: (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid });
    }
  }

  async close(): Promise<void> {
    await Promise.all([this.watcher, ...this.people.map((p) => p.client)].map((c) => c.end()));
  }

  protected async watch(sql: string) { return (await this.watcher.query(sql)).rows ?? []; }
  protected async send(tx: TxId, sql: string) {
    const { rows, rowCount } = await this.people[TX_IDS.indexOf(tx)]!.client.query(sql);
    return { first: firstOf(rows[0]), changed: rowCount ?? 0 };
  }
  protected async isStuck(tx: TxId): Promise<boolean> {
    return (await this.watcher.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS stuck', [this.people[TX_IDS.indexOf(tx)]!.pid])).rows[0].stuck;
  }
  protected begin(level: Level) { return `BEGIN ISOLATION LEVEL ${LEVEL[level]}`; }
  protected clean(tables: string[]) { return tables.map((t) => `DELETE FROM ${t}`); }
  protected async startOver() { await this.watch('DROP SCHEMA public CASCADE; CREATE SCHEMA public'); }
}

export class MyLab extends Lab {
  readonly db = 'mysql';
  protected gaveUp = { ER_LOCK_DEADLOCK: 'deadlock' };
  private people: { client: Connection; id: number }[] = [];
  private watcher!: Connection;
  private options: ConnectionOptions;
  private name: string;

  constructor(options: ConnectionOptions, name: string) {
    super();
    this.options = { ...options, database: name, multipleStatements: true };
    this.name = name;
  }

  async open(): Promise<void> {
    this.watcher = await mysql.createConnection(this.options);
    for (const _ of TX_IDS) {
      const client = await mysql.createConnection(this.options);
      const [rows] = await client.query<mysql.RowDataPacket[]>('SELECT connection_id()');
      this.people.push({ client, id: firstOf(rows[0]) });
    }
  }

  async close(): Promise<void> {
    await Promise.all([this.watcher, ...this.people.map((p) => p.client)].map((c) => c.end()));
  }

  protected async watch(sql: string) {
    const [rows] = await this.watcher.query(sql);
    return Array.isArray(rows) ? rows : [];
  }
  protected async send(tx: TxId, sql: string) {
    const [answer] = await this.people[TX_IDS.indexOf(tx)]!.client.query(sql);
    return Array.isArray(answer) ? { first: firstOf(answer[0]), changed: 0 } : { first: 0, changed: (answer as ResultSetHeader).affectedRows };
  }
  protected async isStuck(tx: TxId): Promise<boolean> {
    const [row] = await this.watch(`SELECT count(*) FROM performance_schema.data_locks l JOIN performance_schema.threads t ON t.thread_id = l.thread_id
      WHERE l.lock_status = 'WAITING' AND t.processlist_id = ${this.people[TX_IDS.indexOf(tx)]!.id}`);
    return firstOf(row) > 0;
  }
  protected begin(level: Level) { return `SET TRANSACTION ISOLATION LEVEL ${LEVEL[level]}; START TRANSACTION`; }
  // deleted rows leave a mark behind for a while, and those can be locked too
  protected clean(tables: string[]) { return tables.map((t) => `TRUNCATE TABLE ${t}`); }
  protected async startOver() { await this.watch(`DROP DATABASE IF EXISTS ${this.name}; CREATE DATABASE ${this.name}; USE ${this.name}`); for (const p of this.people) await p.client.query(`USE ${this.name}`); }
}
