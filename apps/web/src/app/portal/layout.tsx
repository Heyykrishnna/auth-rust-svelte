import type { ReactNode } from 'react';

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh w-full bg-black text-brand-lime">{children}</div>;
}
