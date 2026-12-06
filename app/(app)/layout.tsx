import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import AppShell from '@/components/AppShell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const settings = getSettings();
  return (
    <AppShell user={user} company={settings.company_name || 'انبارداری حرفه‌ای'}>
      {children}
    </AppShell>
  );
}
