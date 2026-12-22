import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getRequestToken } from '@/lib/oauth';
import { redirectTo } from '@/lib/apiResponses';
import { readSession } from '@/lib/session';

export async function GET() {
  // Already signed in: a new login would only add another entry to the user's Discogs applications
  if (await readSession()) return redirectTo('/');

  try {
    const { oauth_token, oauth_token_secret } = await getRequestToken();

    // Store the request token secret in a cookie for the callback phase
    (await cookies()).set('discogs_request_token_secret', oauth_token_secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600, // 10 minutes
    });

    return NextResponse.redirect(`https://www.discogs.com/oauth/authorize?oauth_token=${oauth_token}`);
  } catch (error) {
    console.error('Login error:', error);
    return redirectTo('/?auth=failed');
  }
}
