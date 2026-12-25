import { NextRequest } from 'next/server';
import { DEMO_PERSONA, readPersonaData } from '@/lib/personaStorage';
import { renderPageCard, renderPersonaCard } from '@/lib/shareImage';

/** The images in link previews: ?type= says of which page. For the persona page that is the demo's, whoever asks. */
export async function GET(request: NextRequest) {
  const type = new URL(request.url).searchParams.get('type');
  if (type !== 'persona') return renderPageCard(type);
  return renderPersonaCard(await readPersonaData(DEMO_PERSONA).catch(() => null));
}
