import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export function resolveGroupMeCallbackSecret(): string | null {
  const raw = process.env.GROUPME_CALLBACK_SECRET?.trim();
  return raw || null;
}

/** Production requires a callback secret; dev may omit (local testing only). */
export function assertGroupMeCallbackSecretConfigured(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const secret = resolveGroupMeCallbackSecret();
  if (!secret || secret.length < 16) {
    throw new Error(
      'GROUPME_CALLBACK_SECRET is required in production (≥16 chars). Add it to the callback URL and env.'
    );
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function groupMeCallbackAuthorized(req: Request): boolean {
  const secret = resolveGroupMeCallbackSecret();
  if (!secret) {
    return process.env.NODE_ENV !== 'production';
  }
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ') && safeEqual(auth.slice(7), secret)) {
    return true;
  }
  const q = req.query.token;
  const token =
    typeof q === 'string' ? q : Array.isArray(q) && typeof q[0] === 'string' ? q[0] : '';
  if (token && safeEqual(token, secret)) {
    return true;
  }
  return false;
}