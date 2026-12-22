"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const MESSAGES: Record<string, string> = {
  cancelled: 'Discogs was not connected. You are viewing the guest collection.',
  failed: 'Connecting to Discogs did not work. Please try again.',
  expired: 'Your Discogs connection is no longer valid. Connect again to see your own collection.',
};

/** Tells what happened to a Discogs login, from the ?auth= the auth routes redirect to. */
export function AuthMessage() {
  const text = MESSAGES[useSearchParams().get('auth') ?? ''];
  if (!text) return null;

  return (
    <div role="status" className="mb-11 p-6 rounded-xl bg-surface-container-high flex flex-col md:flex-row md:items-center justify-between gap-4">
      <p className="font-body italic text-lg text-on-surface">{text}</p>
      <div className="flex items-center gap-6 shrink-0 font-label font-bold uppercase text-xs tracking-widest">
        {/* A plain link: <Link> prefetches, which would start a Discogs login */}
        <a href="/api/auth/login" className="inline-flex items-center text-primary hover:text-primary-fixed transition-colors">Connect Discogs</a>
        <Link href="/" replace className="inline-flex items-center text-on-surface-variant/60 hover:text-on-surface transition-colors">Dismiss</Link>
      </div>
    </div>
  );
}
