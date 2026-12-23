import { redirectTo } from '@/lib/apiResponses';
import { clearSession, readSession } from '@/lib/session';

export async function GET() {
  const wasLoggedIn = !!(await readSession());
  await clearSession();
  // Only the user can end the access itself, on Discogs. The message says so.
  return redirectTo(wasLoggedIn ? '/?auth=logged-out' : '/');
}
