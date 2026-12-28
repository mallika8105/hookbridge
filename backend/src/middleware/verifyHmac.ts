import crypto from 'node:crypto';

export type Provider = 'razorpay' | 'github';

export const SIGNATURE_HEADER: Record<Provider, string> = {
  razorpay: 'x-razorpay-signature',
  github: 'x-hub-signature-256',
};

export function computeSignature(secret: string, rawBody: Buffer | string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** What a provider would send in its signature header for this body. */
export function signatureHeaderValue(provider: Provider, secret: string, rawBody: Buffer | string): string {
  const hex = computeSignature(secret, rawBody);
  return provider === 'github' ? `sha256=${hex}` : hex;
}

export type HmacResult = { ok: true } | { ok: false; reason: 'MISSING_SIGNATURE' | 'MALFORMED_SIGNATURE' | 'SIGNATURE_MISMATCH' };

/**
 * Constant-time comparison of the provider's signature with our own HMAC-SHA256 of the raw body.
 * Razorpay sends plain hex; GitHub prefixes it with `sha256=`.
 */
export function verifySignature(
  provider: Provider,
  secret: string,
  rawBody: Buffer | undefined,
  headerValue: string | undefined,
): HmacResult {
  if (!headerValue) return { ok: false, reason: 'MISSING_SIGNATURE' };

  let received = headerValue.trim();
  if (provider === 'github') {
    if (!received.startsWith('sha256=')) return { ok: false, reason: 'MALFORMED_SIGNATURE' };
    received = received.slice('sha256='.length);
  }
  if (!/^[0-9a-f]{64}$/i.test(received)) return { ok: false, reason: 'MALFORMED_SIGNATURE' };

  const expected = Buffer.from(computeSignature(secret, rawBody ?? Buffer.alloc(0)), 'hex');
  const actual = Buffer.from(received, 'hex');
  // timingSafeEqual throws on length mismatch, so the length is checked first (both are 32 bytes here).
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'SIGNATURE_MISMATCH' };
  }
  return { ok: true };
}
