// npm run seed — creates the first admin (if none) and prints an invite link.
//   SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD / SEED_ADMIN_NAME override the local defaults.
//   SEED_RESET_PASSWORD=1 resets the password of an existing admin (npm run admin:reset).
import { hash } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { DEFAULT_REMINDER_PREFS } from '@qbank/shared';
import { config } from '../config.js';
import { createDb, createPool, invites, users } from '../db/db.js';

const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@qbank.local').toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD ?? 'admin12345';
const name = process.env.SEED_ADMIN_NAME ?? 'Admin';
if (config.isProd && !process.env.SEED_ADMIN_PASSWORD) {
  console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in production.');
  process.exit(1);
}

const pool = createPool();
const db = createDb(pool);
try {
  let [admin] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!admin) {
    [admin] = await db
      .insert(users)
      .values({
        email,
        name,
        role: 'admin',
        passwordHash: await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 }),
        emailVerifiedAt: new Date(),
        reminderPrefs: DEFAULT_REMINDER_PREFS,
      })
      .returning();
    console.log(`Admin created: ${email} / ${password}`);
  } else if (process.env.SEED_RESET_PASSWORD === '1') {
    await db
      .update(users)
      .set({ role: 'admin', disabledAt: null, passwordHash: await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 }) })
      .where(eq(users.id, admin.id));
    console.log(`Admin password reset: ${email}`);
  } else {
    console.log(`Admin exists: ${email}`);
  }
  const code = randomBytes(9).toString('base64url');
  await db.insert(invites).values({ code, createdBy: admin!.id, expiresAt: new Date(Date.now() + 14 * 86_400_000) });
  console.log(`Invite link (14 days): ${config.appUrl}/signup?invite=${code}`);
} finally {
  await pool.end();
}
