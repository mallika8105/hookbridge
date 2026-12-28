import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, isUniqueViolation } from '../db/pool.js';
import { requireAuth, signToken } from '../middleware/authJwt.js';
import { HttpError } from '../lib/http.js';

const credentials = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query<{ id: number; email: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, hash],
    );
    const user = rows[0]!;
    res.status(201).json({ user, token: signToken(user) });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'Email already registered');
    throw err;
  }
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const { rows } = await pool.query<{ id: number; email: string; password_hash: string }>(
    'SELECT id, email, password_hash FROM users WHERE email = $1',
    [email],
  );
  const row = rows[0];
  // Same message for unknown email and wrong password: no account enumeration.
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  const user = { id: row.id, email: row.email };
  res.json({ user, token: signToken(user) });
});

authRouter.get('/me', requireAuth(), (req, res) => {
  res.json({ user: req.user });
});
