import { redirectTo } from '@/lib/apiResponses';
import { clearSession, hasSessionCookie } from '@/lib/session';

export async function GET() {
  const wasLoggedIn = await hasSessionCookie();
  await clearSession();
  // Only the user can end the access itself, on Discogs. The message says so.
  return redirectTo(wasLoggedIn ? '/?auth=logged-out' : '/');
}
