import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { migrate } from './migrate.js';
import { config } from '../config.js';

/** Creates a local demo user with one Razorpay and one GitHub endpoint pointing at the mock target. */
const email = process.env.DEMO_EMAIL ?? 'demo@hookbridge.local';
const password = process.env.DEMO_PASSWORD ?? 'hookbridge-demo-123';

await migrate();
const hash = await bcrypt.hash(password, 10);
const { rows } = await pool.query<{ id: number }>(
  `INSERT INTO users (email, password_hash) VALUES ($1, $2)
   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash RETURNING id`,
  [email, hash],
);
const userId = rows[0]!.id;
const target = config.mockTargetUrl;
for (const provider of ['razorpay', 'github'] as const) {
  const name = `${provider}-demo`;
  // Re-running the seed also repoints existing demo endpoints, e.g. after moving from npm to containers.
  const { rowCount } = await pool.query(
    'UPDATE endpoints SET target_url = $3, is_active = TRUE WHERE user_id = $1 AND name = $2',
    [userId, name, target],
  );
  if (!rowCount) {
    await pool.query(
      'INSERT INTO endpoints (user_id, name, provider, secret, target_url) VALUES ($1, $2, $3, $4, $5)',
      [userId, name, provider, `whsec_demo_${provider}_0123456789abcdef`, target],
    );
  }
}
console.log(`[seed] demo user ${email} ready (password from DEMO_PASSWORD)`);
await pool.end();
