import { cookies } from 'next/headers';
import { LoginRevokedError, type DiscogsAuth } from './discogs';
import { getIdentity } from './oauth';
import { enqueueDiscogsRequest } from './rateLimiter';
import { openSession, readUnsealedSession, sealSession, type Session } from './sessionCookie';

/**
 * The Discogs login, kept in an HTTP-only cookie that only this server can read or write (see sessionCookie.ts).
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

/** Throws when an old cookie could not be checked: LoginRevokedError if it is no longer valid, others are worth a retry. */
export async function readSession(): Promise<Session | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  const consumerSecret = process.env.DISCOGS_CONSUMER_SECRET;
  if (!value || !consumerSecret) return null;
  const unsealed = readUnsealedSession(value);
  return unsealed ? upgradeSession(unsealed) : openSession(value, consumerSecret);
}

/**
 * Cookies from before December 2026 were not sealed. Throwing them away would make people log in again,
 * and add another entry to their Discogs applications. So Discogs says whose it is, and it is replaced.
 * Can go in February 2028: by then the last one has expired.
 */
async function upgradeSession({ token, secret }: Session): Promise<Session> {
  // Anyone can write such a cookie, so all of them together share one turn per second
  const res = await enqueueDiscogsRequest('old-logins', () => getIdentity(token, secret));
  if (res.status === 401) throw new LoginRevokedError('Discogs login is no longer valid');
  if (!res.ok) throw new Error(`Could not check an old login: ${res.status}`);
  const { username } = await res.json();
  const session = { token, secret, username };
  await writeSession(session);
  return session;
}

export async function writeSession(session: Session): Promise<void> {
  (await cookies()).set(COOKIE, sealSession(session, process.env.DISCOGS_CONSUMER_SECRET!), cookieOptions);
}

/** Whether there is a login to end. Does not check it. */
export const hasSessionCookie = async (): Promise<boolean> => (await cookies()).has(COOKIE);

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
