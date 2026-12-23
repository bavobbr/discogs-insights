import { NextRequest, NextResponse } from 'next/server';
import { CollectionHiddenError, fetchCollection } from '@/lib/discogs';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { writePublicUsername } from '@/lib/session';

const MAX_LENGTH = 64;

/**
 * Shows someone's public collection from now on, without a login: we only remember the name.
 * Asks Discogs first, so a typo or a private collection is explained where the name was typed.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  // Only dots would be a step up in the address on Discogs instead of a name in it
  if (!username || username.length > MAX_LENGTH || /^\.+$/.test(username)) {
    return NextResponse.json({ error: 'unknown' }, { status: 404 });
  }

  try {
    const collection = await fetchCollection({ method: 'pat', username }, 1, 1);
    if (!collection) return NextResponse.json({ error: 'failed' }, { status: 502 });
    if (collection.pagination.items === 0) return NextResponse.json({ error: 'empty' }, { status: 422 });
    await writePublicUsername(username);
    return NextResponse.json({ username });
  } catch (error) {
    if (error instanceof CollectionHiddenError) {
      return NextResponse.json({ error: error.reason }, { status: error.reason === 'private' ? 403 : 404 });
    }
    return discogsErrorResponse(error, 'Username');
  }
}
