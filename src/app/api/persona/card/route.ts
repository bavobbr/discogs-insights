import { NextResponse } from 'next/server';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { getPersonaKey, readPersonaData } from '@/lib/personaStorage';
import { readAuth } from '@/lib/session';
import { renderPersonaCard } from '@/lib/shareImage';

/** The visitor's own persona as an image, to share. */
export async function GET() {
  try {
    const persona = await readPersonaData(getPersonaKey(await readAuth()));
    if (!persona) return NextResponse.json({ error: 'No persona found' }, { status: 404 });
    // The same address gives everyone their own image
    return await renderPersonaCard(persona, { 'Cache-Control': 'private, no-store' });
  } catch (error) {
    return discogsErrorResponse(error, 'Persona card');
  }
}
