import { NextRequest, NextResponse } from 'next/server';
import { readMasterYears, readPriceSuggestions, readReleaseDetails } from '@/lib/discogsCache';
import { BULK_LIMIT } from '@/lib/cachePolicy';
import { getAccountCurrency } from '@/lib/accountCurrency';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readAuth } from '@/lib/session';

/**
 * Looks up many masters, releases or prices in the server cache at once. Whatever is missing
 * from the answer has to be requested from Discogs one by one.
 *
 * GET /api/discogs/cached?type=master|release|price&ids=1,2,3
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');
  const ids = (searchParams.get('ids') ?? '').split(',').map(Number);

  if ((type !== 'master' && type !== 'release' && type !== 'price') || ids.length > BULK_LIMIT || !ids.every(id => Number.isInteger(id) && id > 0)) {
    return NextResponse.json({ error: 'Invalid type or ids' }, { status: 400 });
  }
  if (type === 'master') return NextResponse.json(await readMasterYears(ids));
  if (type === 'price') return NextResponse.json(await readPriceSuggestions(ids));
  try {
    return NextResponse.json(await readReleaseDetails(ids, await getAccountCurrency(await readAuth())));
  } catch (error) {
    return discogsErrorResponse(error, 'Cached');
  }
}
