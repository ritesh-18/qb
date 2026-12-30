import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { config } from '../config.js';
import * as schema from './schema.js';
import { events } from './events-schema.js';

export const fullSchema = { ...schema, events };
export type Db = NodePgDatabase<typeof fullSchema>;
export const DB = Symbol('DB');

export function createPool(): pg.Pool {
  return new pg.Pool({ connectionString: config.databaseUrl, max: Number(process.env.DB_POOL_MAX ?? 10) });
}

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema: fullSchema });
}

export * from './schema.js';
export { events } from './events-schema.js';
