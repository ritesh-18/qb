// npm run content:sync — imports the practice/ folders into Postgres.
import { config } from '../config.js';
import { syncContent } from '../content/sync.js';
import { createDb, createPool } from '../db/db.js';

const pool = createPool();
try {
  const t0 = Date.now();
  const r = await syncContent(createDb(pool), config.contentDir);
  console.log(`Content synced from ${config.contentDir} in ${Date.now() - t0} ms: ${r.added} added, ${r.updated} updated, ${r.archived} archived, ${r.total} total.`);
} finally {
  await pool.end();
}
