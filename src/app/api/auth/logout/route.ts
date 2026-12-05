import { fail, ok } from '@/lib/api';
import { signOut } from '@/lib/auth';

export async function POST() {
  try {
    await signOut();
    return ok({ done: true });
  } catch (e) {
    return fail(e);
  }
}
