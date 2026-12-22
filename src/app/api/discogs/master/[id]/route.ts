import { NextRequest, NextResponse } from 'next/server';
import { fetchMasterYear, DiscogsAuth } from '@/lib/discogs';
import { RateLimitError } from '@/lib/rateLimiter';
import { cookies } from 'next/headers';
import { readMasterYears, writeMasterYear } from '@/lib/discogsCache';
import { CACHE_HIT } from '@/lib/cachePolicy';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseInt(idParam, 10);

  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid Master ID' }, { status: 400 });
  }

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
        method: 'oauth',
      };
    } catch {
      // Fall through to PAT auth
    }
  }

  try {
    const cached = (await readMasterYears([id]))[id];
    if (cached) return NextResponse.json(cached, CACHE_HIT);

    const year = await fetchMasterYear(id, auth);
    await writeMasterYear({ id, year });
    return NextResponse.json({ id, year });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json(
        { error: 'Rate limited', retryAfterMs: error.retryAfterMs },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(error.retryAfterMs / 1000)) } }
      );
    }
    console.error('[Master route] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
