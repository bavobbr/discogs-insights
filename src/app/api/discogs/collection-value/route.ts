import { NextResponse } from 'next/server';
import { DEFAULT_USERNAME, fetchCollectionValue, DiscogsAuth } from '@/lib/discogs';
import { readCollectionValue, writeCollectionValue } from '@/lib/discogsCache';
import { CACHE_HIT } from '@/lib/cachePolicy';
import { RateLimitError } from '@/lib/rateLimiter';
import { cookies } from 'next/headers';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get('discogs_session')?.value;
  let auth: DiscogsAuth | undefined;

  if (session) {
    try {
      const parsed = JSON.parse(session);
      auth = {
        token: parsed.token,
        secret: parsed.secret,
        username: parsed.username,
        method: 'oauth'
      };
    } catch (e) {
      console.error('Failed to parse discogs session cookie:', e);
    }
  }

  try {
    const cached = auth ? null : await readCollectionValue(DEFAULT_USERNAME);
    if (cached) return NextResponse.json(cached, CACHE_HIT);

    const data = await fetchCollectionValue(auth);
    if (!data) {
      return NextResponse.json({ error: 'Failed to fetch collection value' }, { status: 500 });
    }
    if (!auth) await writeCollectionValue(DEFAULT_USERNAME, data);
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json(
        { error: 'Rate limited', retryAfterMs: error.retryAfterMs },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(error.retryAfterMs / 1000)) } }
      );
    }
    console.error('Collection value API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
