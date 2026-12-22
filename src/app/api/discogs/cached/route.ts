import { NextRequest, NextResponse } from 'next/server';
import { readMasterYears, readReleaseDetails } from '@/lib/discogsCache';
import { BULK_LIMIT } from '@/lib/cachePolicy';
import { getAccountCurrency } from '@/lib/accountCurrency';
import { readAuth } from '@/lib/session';

/**
 * Looks up many masters or releases in the server cache at once. Whatever is missing
 * from the answer has to be requested from Discogs one by one.
 *
 * GET /api/discogs/cached?type=master|release&ids=1,2,3
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');
  const ids = (searchParams.get('ids') ?? '').split(',').map(Number);

  if ((type !== 'master' && type !== 'release') || ids.length > BULK_LIMIT || !ids.every(id => Number.isInteger(id) && id > 0)) {
    return NextResponse.json({ error: 'Invalid type or ids' }, { status: 400 });
  }
  if (type === 'master') return NextResponse.json(await readMasterYears(ids));
  return NextResponse.json(await readReleaseDetails(ids, await getAccountCurrency(await readAuth())));
}
