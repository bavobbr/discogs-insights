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

/** The other way in: only the name of someone whose collection is public on Discogs. Gives access to nothing. */
const PUBLIC_COOKIE = 'discogs_public_username';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
} as const;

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
  (await cookies()).set(COOKIE, JSON.stringify({ token, secret, username }), cookieOptions);
}

export async function readPublicUsername(): Promise<string | undefined> {
  return (await cookies()).get(PUBLIC_COOKIE)?.value;
}

export async function writePublicUsername(username: string): Promise<void> {
  (await cookies()).set(PUBLIC_COOKIE, username, cookieOptions);
}

export async function clearPublicUsername(): Promise<void> {
  (await cookies()).delete(PUBLIC_COOKIE);
}

/** Back to the demo collection, whichever way in was used. */
export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
  await clearPublicUsername();
}

/** Whose collection to show, and how to ask Discogs for it. Undefined for the demo collection. */
export async function readAuth(): Promise<DiscogsAuth | undefined> {
  const session = await readSession();
  if (session) return { ...session, method: 'oauth' };
  const username = await readPublicUsername();
  return username ? { username, method: 'pat' } : undefined;
}
