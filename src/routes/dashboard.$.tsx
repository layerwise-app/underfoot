import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import { StaffApp } from '~/components/staff/StaffApp';
import type { Backend } from '~/components/staff/kit';
import { callStaff, getStaff, staffCall } from '~/lib/api/staff.functions';
import { signOut } from '~/lib/auth-client';
import type { StaffResult } from '~/server/staff';
import { shelter } from '~/shelter.config';
import { seo } from '~/utils/seo';

/** The guard only picks the right page. Every staff function checks the role
 * again on the server. */
export const Route = createFileRoute('/dashboard/$')({
  beforeLoad: async () => {
    const staff = await getStaff();
    if (!staff) throw redirect({ to: '/sign-in' });
    if (!staff.role) throw redirect({ to: '/sign-in', search: { no: 'yes' } });
    return { staff: { ...staff, role: staff.role } };
  },
  head: () => seo({ title: `Staff: ${shelter.name}`, noindex: true }),
  component: Dashboard
});

function Dashboard() {
  const { staff } = Route.useRouteContext();
  const { _splat } = Route.useParams();
  const router = useRouter();
  const backend = useMemo<Backend>(
    () => ({
      base: '/dashboard',
      call: callStaff,
      addPhoto: async (animalId, alt, ready) => {
        const form = new FormData();
        for (const [key, value] of Object.entries({ animalId, alt, kind: ready.kind, width: ready.width, height: ready.height })) form.set(key, String(value));
        for (const { suffix, blob } of ready.files) form.append('file', blob, suffix);
        return (await staffCall({ data: form })) as StaffResult<{ src: string }>;
      },
      leave: () => void signOut().finally(() => router.navigate({ to: '/sign-in' }))
    }),
    [router]
  );
  return <StaffApp backend={backend} path={_splat ?? ''} role={staff.role} name={staff.name} />;
}
