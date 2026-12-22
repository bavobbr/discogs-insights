import { cookies } from 'next/headers';
import type { DiscogsAuth } from './discogs';

/**
 * The Discogs login, kept in an HTTP-only cookie.
 *
 * Every new login adds another entry to the user's list of authorized applications on Discogs,
 * so a login is kept as long as possible: 400 days is the most browsers allow, and every visit
 * starts that period again (see /api/auth/me).
 */
const COOKIE = 'discogs_session';
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export interface Session {
  token: string;
  secret: string;
  username: string;
}

export async function readSession(): Promise<Session | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  try {
    const { token, secret, username } = JSON.parse(value);
    return token && secret && username ? { token, secret, username } : null;
  } catch {
    return null;
  }
}

export async function writeSession({ token, secret, username }: Session): Promise<void> {
  (await cookies()).set(COOKIE, JSON.stringify({ token, secret, username }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** Credentials for Discogs calls. Undefined for guests, who use the site's own token. */
export async function readAuth(): Promise<DiscogsAuth | undefined> {
  const session = await readSession();
  return session ? { ...session, method: 'oauth' } : undefined;
}
