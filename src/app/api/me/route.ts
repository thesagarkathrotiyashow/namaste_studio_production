import { fail, ok } from '@/lib/api';
import { currentAdmin } from '@/lib/auth';

export async function GET() {
  try {
    return ok({ admin: await currentAdmin() });
  } catch (e) {
    return fail(e);
  }
}
