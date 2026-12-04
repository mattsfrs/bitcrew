import { openDb } from './client.ts';
import { DB_FILE } from '../config.ts';
import { seed } from './seed.ts';
const db = openDb(DB_FILE);
seed(db);
console.log(`[nexus] migrations + seed applied to ${DB_FILE}`);
