import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { signatureHeaderValue, verifySignature } from './verifyHmac.js';

const secret = 'whsec_test';
const body = Buffer.from('{"event":"payment.captured","payload":{}}');

describe('verifySignature', () => {
  it('accepts a valid Razorpay signature (plain hex)', () => {
    const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
    expect(verifySignature('razorpay', secret, body, sig)).toEqual({ ok: true });
  });

  it('accepts a valid GitHub signature (sha256= prefix)', () => {
    const sig = signatureHeaderValue('github', secret, body);
    expect(sig.startsWith('sha256=')).toBe(true);
    expect(verifySignature('github', secret, body, sig)).toEqual({ ok: true });
  });

  it('rejects a GitHub signature without the sha256= prefix', () => {
    const sig = signatureHeaderValue('razorpay', secret, body);
    expect(verifySignature('github', secret, body, sig)).toEqual({ ok: false, reason: 'MALFORMED_SIGNATURE' });
  });

  it('rejects a missing signature', () => {
    expect(verifySignature('razorpay', secret, body, undefined)).toEqual({ ok: false, reason: 'MISSING_SIGNATURE' });
  });

  it('rejects when the body was tampered with', () => {
    const sig = signatureHeaderValue('razorpay', secret, body);
    const tampered = Buffer.from(body.toString().replace('captured', 'refunded'));
    expect(verifySignature('razorpay', secret, tampered, sig)).toEqual({ ok: false, reason: 'SIGNATURE_MISMATCH' });
  });

  it('rejects a signature made with a different secret', () => {
    const sig = signatureHeaderValue('razorpay', 'other-secret', body);
    expect(verifySignature('razorpay', secret, body, sig)).toEqual({ ok: false, reason: 'SIGNATURE_MISMATCH' });
  });

  it('rejects non-hex or short signatures without throwing', () => {
    expect(verifySignature('razorpay', secret, body, 'abc')).toEqual({ ok: false, reason: 'MALFORMED_SIGNATURE' });
    expect(verifySignature('razorpay', secret, body, 'z'.repeat(64))).toEqual({ ok: false, reason: 'MALFORMED_SIGNATURE' });
  });

  it('is sensitive to whitespace: re-serialised JSON does not verify', () => {
    const sig = signatureHeaderValue('razorpay', secret, body);
    const reserialised = Buffer.from(JSON.stringify(JSON.parse(body.toString()), null, 2));
    expect(verifySignature('razorpay', secret, reserialised, sig).ok).toBe(false);
  });
});
