// npm run db:migrate — applies drizzle/*.sql in order (idempotent).
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { createDb, createPool } from '../db/db.js';

const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));
const pool = createPool();
try {
  await migrate(createDb(pool), { migrationsFolder: folder });
  console.log('Migrations applied.');
} finally {
  await pool.end();
}
