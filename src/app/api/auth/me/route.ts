import { NextResponse } from 'next/server';
import { readSession, writeSession } from '@/lib/session';

/** Asked once per page load, which makes it the place to extend the login. */
export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ authenticated: false });

  await writeSession(session);
  return NextResponse.json({ authenticated: true, username: session.username });
}
