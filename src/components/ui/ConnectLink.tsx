"use client";

import { usePathname } from 'next/navigation';
import { getReturnPage } from '@/lib/demo';

/** Starts a Discogs login that leads back to this page. */
export function ConnectLink({ className, children }: { className: string; children: React.ReactNode }) {
  const page = getReturnPage(usePathname());
  return (
    // A plain link: <Link> prefetches, which would start a Discogs login just by showing it
    <a href={page === '/' ? '/api/auth/login' : `/api/auth/login?from=${encodeURIComponent(page)}`} className={className}>
      {children}
    </a>
  );
}
