import { getCurrentAdmin } from '@/lib/auth';
import { jsonOk } from '@/lib/api-utils';

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return jsonOk({ authenticated: false, user: null });
  }
  return jsonOk({
    authenticated: true,
    user: {
      email: admin.email,
      name: admin.name,
      role: admin.role,
    },
  });
}
