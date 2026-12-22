import { NextResponse } from 'next/server';
import { DEFAULT_USERNAME, fetchCollectionValue } from '@/lib/discogs';
import { readCollectionValue, writeCollectionValue } from '@/lib/discogsCache';
import { CACHE_HIT } from '@/lib/cachePolicy';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readAuth } from '@/lib/session';

export async function GET() {
  const auth = await readAuth();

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
    return discogsErrorResponse(error, 'Collection value');
  }
}
