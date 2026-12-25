import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { getAccessToken, getIdentity } from '@/lib/oauth';
import { redirectTo } from '@/lib/apiResponses';
import { clearPublicUsername, writeSession } from '@/lib/session';
import { getReturnPage } from '@/lib/demo';

/** Discogs sends the user back here after they authorized, or refused, the app. */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  if (searchParams.has('denied')) return redirectTo('/?auth=cancelled');

  const requestToken = searchParams.get('oauth_token');
  const verifier = searchParams.get('oauth_verifier');
  const cookieStore = await cookies();
  const requestSecret = cookieStore.get('discogs_request_token_secret')?.value;
  if (!requestToken || !verifier || !requestSecret) return redirectTo('/?auth=failed');

  try {
    // 3rd Leg: Exchange request token for access token
    const { oauth_token: token, oauth_token_secret: secret } = await getAccessToken(requestToken, requestSecret, verifier);
    const identity = await getIdentity(token, secret);
    if (!identity.ok) throw new Error(`Failed to get identity: ${identity.status}`);
    const { username } = await identity.json();

    await writeSession({ token, secret, username });
    await clearPublicUsername();
    cookieStore.delete('discogs_request_token_secret');
    const returnPage = getReturnPage(cookieStore.get('login_return_page')?.value);
    cookieStore.delete('login_return_page');
    return redirectTo(`${returnPage}?oauth_success=1`);
  } catch (error) {
    console.error('OAuth Callback Error:', error);
    return redirectTo('/?auth=failed');
  }
}
