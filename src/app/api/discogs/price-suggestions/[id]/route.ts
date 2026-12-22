import { NextRequest, NextResponse } from 'next/server';
import { fetchPriceSuggestions } from '@/lib/discogs';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readAuth } from '@/lib/session';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseInt(idParam, 10);

  if (isNaN(id)) {
    return NextResponse.json({ error: 'Invalid Release ID' }, { status: 400 });
  }

  const auth = await readAuth();

  try {
    const data = await fetchPriceSuggestions(id, auth);
    
    if (!data) {
      // Return 404 or empty object if no suggestions found
      return NextResponse.json({});
    }

    return NextResponse.json(data);
  } catch (error) {
    return discogsErrorResponse(error, 'Price suggestions');
  }
}
