import 'express';

declare global {
  namespace Express {
    interface Request {
      /** Exact bytes received, kept for HMAC verification. */
      rawBody?: Buffer;
      user?: { id: number; email: string };
    }
  }
}

export {};
