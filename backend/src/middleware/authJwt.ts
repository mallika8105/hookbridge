import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

interface TokenClaims {
  sub: string;
  email: string;
}

export function signToken(user: { id: number; email: string }): string {
  return jwt.sign({ email: user.email }, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): { id: number; email: string } {
  const claims = jwt.verify(token, config.jwtSecret) as TokenClaims;
  return { id: Number(claims.sub), email: claims.email };
}

/**
 * Accepts `Authorization: Bearer <jwt>`. EventSource cannot set headers,
 * so the SSE route may also pass the token as `?token=`.
 */
export function requireAuth(opts: { allowQueryToken?: boolean } = {}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.header('authorization');
    let token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token && opts.allowQueryToken && typeof req.query.token === 'string') {
      token = req.query.token;
    }
    if (!token) {
      res.status(401).json({ error: 'Missing bearer token' });
      return;
    }
    try {
      req.user = verifyToken(token);
      next();
    } catch (err) {
      const expired = err instanceof jwt.TokenExpiredError;
      res.status(401).json({ error: expired ? 'Token expired' : 'Invalid token' });
    }
  };
}
