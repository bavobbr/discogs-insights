import { NextRequest, NextResponse } from 'next/server';
import { readMasterYears, readReleaseDetails } from '@/lib/discogsCache';
import { BULK_LIMIT } from '@/lib/cachePolicy';

/**
 * Looks up many masters or releases in the server cache at once. Never calls Discogs:
 * whatever is missing from the answer has to be requested one by one.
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
  return NextResponse.json(type === 'master' ? await readMasterYears(ids) : await readReleaseDetails(ids));
}
