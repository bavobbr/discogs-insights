import { NextResponse } from 'next/server';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { readPublicUsername, readSession, writePublicUsername, writeSession } from '@/lib/session';

/** Asked once per page load, which makes it the place to extend the login. */
export async function GET() {
  try {
    const session = await readSession();
    if (session) {
      await writeSession(session);
      return NextResponse.json({ authenticated: true, username: session.username });
    }
  } catch (error) {
    return discogsErrorResponse(error, 'Login');
  }

  const username = await readPublicUsername();
  if (!username) return NextResponse.json({ authenticated: false });
  await writePublicUsername(username);
  return NextResponse.json({ authenticated: false, username });
}
