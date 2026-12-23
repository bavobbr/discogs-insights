import { NextResponse } from 'next/server';
import { CollectionHiddenError, LoginRevokedError } from './discogs';
import { RateLimitError } from './rateLimiter';
import { clearSession } from './session';

/** Turns an error from a Discogs call into the answer the browser knows how to handle. */
export async function discogsErrorResponse(error: unknown, label: string): Promise<NextResponse> {
  if (error instanceof RateLimitError) {
    return NextResponse.json(
      { error: 'Rate limited', retryAfterMs: error.retryAfterMs },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(error.retryAfterMs / 1000)) } }
    );
  }
  if (error instanceof LoginRevokedError) {
    await clearSession();
    return NextResponse.json({ error: 'Discogs login is no longer valid' }, { status: 401 });
  }
  if (error instanceof CollectionHiddenError) {
    await clearSession();
    return NextResponse.json({ error: error.reason }, { status: 403 });
  }
  console.error(`[${label}] Error:`, error);
  return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
}

/**
 * Redirects to a page of this site. The address is relative, so it is right on every host;
 * NextResponse.redirect needs a full URL.
 */
export function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 307, headers: { Location: path } });
}
