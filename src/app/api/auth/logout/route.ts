import { redirectTo } from '@/lib/apiResponses';
import { clearSession } from '@/lib/session';

export async function GET() {
  await clearSession();
  return redirectTo('/');
}
