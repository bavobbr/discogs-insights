import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getRequestToken } from '@/lib/oauth';
import { redirectTo } from '@/lib/apiResponses';
import { getReturnPage } from '@/lib/demo';
import { LoginRevokedError } from '@/lib/discogs';
import { readSession } from '@/lib/session';

export async function GET(request: NextRequest) {
  const returnPage = getReturnPage(new URL(request.url).searchParams.get('from'));

  try {
    // Already signed in: a new login would only add another entry to the user's Discogs applications
    if (await hasLogin()) return redirectTo(returnPage);

    const { oauth_token, oauth_token_secret } = await getRequestToken();

    // Store the request token secret in a cookie for the callback phase
    const options = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
    } as const;
    const cookieStore = await cookies();
    cookieStore.set('discogs_request_token_secret', oauth_token_secret, options);
    cookieStore.set('login_return_page', returnPage, options);

    return NextResponse.redirect(`https://www.discogs.com/oauth/authorize?oauth_token=${oauth_token}`);
  } catch (error) {
    console.error('Login error:', error);
    return redirectTo('/?auth=failed');
  }
}

/** A login that was revoked on Discogs is no login: this is how to get a new one. */
async function hasLogin(): Promise<boolean> {
  try {
    return !!(await readSession());
  } catch (error) {
    if (error instanceof LoginRevokedError) return false;
    throw error;
  }
}
