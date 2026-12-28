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
const target = `${config.publicBaseUrl}/mock-target`;
for (const provider of ['razorpay', 'github'] as const) {
  await pool.query(
    `INSERT INTO endpoints (user_id, name, provider, secret, target_url)
     SELECT $1, $2, $3, $4, $5
     WHERE NOT EXISTS (SELECT 1 FROM endpoints WHERE user_id = $1 AND provider = $3)`,
    [userId, `${provider}-demo`, provider, `whsec_demo_${provider}_0123456789abcdef`, target],
  );
}
console.log(`[seed] demo user ${email} ready (password from DEMO_PASSWORD)`);
await pool.end();
