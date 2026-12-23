import { NextRequest, NextResponse } from 'next/server';
import { fetchPriceSuggestion } from '@/lib/discogs';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readPriceSuggestions, writePriceSuggestion } from '@/lib/discogsCache';
import { CACHE_HIT } from '@/lib/cachePolicy';

/** Discogs' price suggestions for a release. The same for every visitor, logged in or not. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid Release ID' }, { status: 400 });
  }

  try {
    const cached = (await readPriceSuggestions([id]))[id];
    if (cached) return NextResponse.json(cached, CACHE_HIT);

    const price = await fetchPriceSuggestion(id);
    await writePriceSuggestion(price);
    return NextResponse.json(price);
  } catch (error) {
    return discogsErrorResponse(error, 'Price');
  }
}
