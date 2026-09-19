/**
 * Database — Core SQLite wrapper for the persistence layer.
 *
 * Uses Node.js built-in `node:sqlite` (available in Node 24+ / Electron 44+).
 * Runs in the Electron MAIN PROCESS only — never in the renderer.
 *
 * Responsibilities:
 * - Open/close database connections
 * - Run migrations
 * - Provide transaction support
 * - WAL mode for crash safety
 */

import { DatabaseSync } from 'node:sqlite';
import { migrations } from './migrations/index.js';

export class Database {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.initialize();
  }

  /** Get the raw DatabaseSync instance for repositories. */
  get connection(): DatabaseSync {
    return this.db;
  }

  /** Initialize database settings and run migrations. */
  private initialize(): void {
    // Enable WAL mode for crash safety and better concurrency
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA foreign_keys = ON');
    this.db.exec('PRAGMA busy_timeout = 5000');

    // Ensure migration tracking table exists
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version   INTEGER PRIMARY KEY,
        name      TEXT NOT NULL,
        appliedAt TEXT NOT NULL
      )
    `);

    // Run pending migrations
    this.runMigrations();
  }

  /** Run all pending migrations in order. */
  private runMigrations(): void {
    const applied = this.getAppliedVersions();

    for (const migration of migrations) {
      if (applied.has(migration.version)) continue;

      try {
        // Run migration inside a transaction
        this.transaction(() => {
          migration.up(this.db);
          this.db.prepare(
            'INSERT INTO _migrations (version, name, appliedAt) VALUES (?, ?, ?)',
          ).run(migration.version, migration.name, new Date().toISOString());
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(
          `Migration ${migration.version} (${migration.name}) failed: ${msg}`,
        );
      }
    }
  }

  /** Get set of already-applied migration versions. */
  private getAppliedVersions(): Set<number> {
    const rows = this.db.prepare('SELECT version FROM _migrations').all() as unknown as { version: number }[];
    return new Set(rows.map((r) => r.version));
  }

  /** Get the current schema version. */
  getSchemaVersion(): number {
    const row = this.db.prepare(
      'SELECT MAX(version) as version FROM _migrations',
    ).get() as unknown as { version: number | null } | undefined;
    return row?.version ?? 0;
  }

  /** Run a function inside a transaction. Rolls back on error. */
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** Close the database connection. */
  close(): void {
    this.db.close();
  }
}
