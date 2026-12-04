import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.ts';
import { MIGRATIONS_DIR } from '../config.ts';

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema }) as DB;
  // Migrations that rebuild a table (DROP + RENAME) must run with foreign keys OFF: the PRAGMA inside a
  // migration is ignored within its transaction, and with FKs ON the DROP would cascade-delete child rows
  // (comments, dependencies, artifacts). Integrity is checked right after.
  sqlite.pragma('foreign_keys = OFF');
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  sqlite.pragma('foreign_keys = ON');
  const broken = sqlite.pragma('foreign_key_check') as unknown[];
  if (broken.length) throw new Error(`Banco de dados com ${broken.length} referência(s) inválida(s) após a migração. Restaure um backup de data/backups.`);
  return db;
}

/** Online backup to data/backups. Returns the backup path. */
export async function backupDb(db: DB, dir: string): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `nexus-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  await db.$client.backup(target);
  return target;
}
