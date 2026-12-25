import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Seals the login cookie, so that only this server can read or write it (AES-256-GCM).
 * Without that, anyone could put another username in it.
 *
 * The key is made from the Discogs consumer secret, which every login already depends on:
 * with another secret the logins would stop working anyway.
 */
export interface Session {
  token: string;
  secret: string;
  username: string;
}

const PREFIX = 'v1.';
const IV_BYTES = 12;
const TAG_BYTES = 16;

const getKey = (consumerSecret: string) => Buffer.from(hkdfSync('sha256', consumerSecret, '', 'vinyl-pulse session cookie', 32));

const toSession = (json: string): Session | null => {
  const { token, secret, username } = JSON.parse(json);
  return [token, secret, username].every(value => value && typeof value === 'string') ? { token, secret, username } : null;
};

export function sealSession({ token, secret, username }: Session, consumerSecret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', getKey(consumerSecret), iv);
  const sealed = Buffer.concat([cipher.update(JSON.stringify({ token, secret, username }), 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url');
}

/** Null for anything this server did not write. */
export function openSession(value: string, consumerSecret: string): Session | null {
  if (!value.startsWith(PREFIX)) return null;
  try {
    const bytes = Buffer.from(value.slice(PREFIX.length), 'base64url');
    const tagEnd = IV_BYTES + TAG_BYTES;
    const decipher = createDecipheriv('aes-256-gcm', getKey(consumerSecret), bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(bytes.subarray(IV_BYTES, tagEnd));
    return toSession(Buffer.concat([decipher.update(bytes.subarray(tagEnd)), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

/** A cookie from before they were sealed. Anyone can write one, so ask Discogs whose it is before using it. */
export function readUnsealedSession(value: string): Session | null {
  try {
    return toSession(value);
  } catch {
    return null;
  }
}
