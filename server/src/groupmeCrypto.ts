import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const PREFIX_V1 = 'v1:';
const PREFIX_PLAIN = 'plain:';
const IV_LEN = 12;
const TAG_LEN = 16;

function encryptionKey(): Buffer | null {
  const raw = process.env.GROUPME_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const buf = Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error('GROUPME_ENCRYPTION_KEY must be 32 bytes (base64-encoded)');
  }
  return buf;
}

/** Encrypt bot token for storage. Requires GROUPME_ENCRYPTION_KEY in production-like envs. */
export function encryptGroupMeToken(plaintext: string): string {
  const key = encryptionKey();
  if (!key) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('GROUPME_ENCRYPTION_KEY is required in production');
    }
    return `${PREFIX_PLAIN}${plaintext}`;
  }
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX_V1}${Buffer.concat([iv, tag, enc]).toString('base64')}`;
}

export function decryptGroupMeToken(stored: string): string {
  if (stored.startsWith(PREFIX_PLAIN)) {
    return stored.slice(PREFIX_PLAIN.length);
  }
  if (!stored.startsWith(PREFIX_V1)) {
    return stored;
  }
  const key = encryptionKey();
  if (!key) {
    throw new Error('GROUPME_ENCRYPTION_KEY required to decrypt bot token');
  }
  const raw = Buffer.from(stored.slice(PREFIX_V1.length), 'base64');
  const iv = raw.subarray(0, IV_LEN);
  const tag = raw.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const data = raw.subarray(IV_LEN + TAG_LEN);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}