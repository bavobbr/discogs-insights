import { NextRequest, NextResponse } from 'next/server';
import { fetchMasterYear } from '@/lib/discogs';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readAuth } from '@/lib/session';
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

  try {
    const auth = await readAuth();
    const cached = (await readMasterYears([id]))[id];
    if (cached) return NextResponse.json(cached, CACHE_HIT);

    const year = await fetchMasterYear(id, auth);
    await writeMasterYear({ id, year });
    return NextResponse.json({ id, year });
  } catch (error) {
    return discogsErrorResponse(error, 'Master');
  }
}
