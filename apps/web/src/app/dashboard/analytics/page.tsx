'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DashboardAnalyticsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    document.title = 'Analytics — Signet Control Plane';
    router.replace('/control?section=analytics');
  }, [router]);

  return (
    <div className="flex min-h-[60dvh] items-center justify-center text-sm text-brand-text-secondary">
      <p role="status" className="flex items-center gap-3">
        <span className="spinner" aria-hidden="true" />
        Opening analytics…
      </p>
    </div>
  );
}
