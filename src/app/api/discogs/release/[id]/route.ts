import { NextRequest, NextResponse } from 'next/server';
import { fetchReleaseDetails } from '@/lib/discogs';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { getAccountCurrency } from '@/lib/accountCurrency';
import { readAuth } from '@/lib/session';
import { readReleaseDetails, writeReleaseDetails } from '@/lib/discogsCache';
import { CACHE_HIT } from '@/lib/cachePolicy';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseInt(idParam, 10);

  if (isNaN(id)) {
    return NextResponse.json({ error: 'Invalid Release ID' }, { status: 400 });
  }

  try {
    const auth = await readAuth();
    const currency = await getAccountCurrency(auth);
    const cached = (await readReleaseDetails([id], currency))[id];
    if (cached) return NextResponse.json(cached, CACHE_HIT);

    const data = await fetchReleaseDetails(id, currency, auth);

    if (!data) {
      return NextResponse.json({ error: 'Failed to fetch from Discogs' }, { status: 500 });
    }

    await writeReleaseDetails(data);
    return NextResponse.json(data);
  } catch (error) {
    return discogsErrorResponse(error, 'Release');
  }
}
