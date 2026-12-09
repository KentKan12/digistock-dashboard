'use client';

import { useEffect, useState } from 'react';
import LoginView from '@/components/LoginView';
import DashboardShell from '@/components/DashboardShell';

export default function HomePage() {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((json) => {
        if (active && json?.ok && json.data?.authenticated) {
          setUser(json.data.user);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F4F6] text-sm text-gray-600">
        Memuat sesi Admin Operasional &amp; Inventaris DigiStock...
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={(u) => setUser(u)} />;
  }

  return <DashboardShell user={user} onLogout={() => setUser(null)} />;
}
