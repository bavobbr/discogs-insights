"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

// Plain links: <Link> prefetches, which would start a Discogs login
const LOG_IN = { label: 'Log in with Discogs', href: '/api/auth/login' };
const REMOVE_ACCESS = { label: 'Remove access on Discogs', href: 'https://www.discogs.com/settings/applications' };

const MESSAGES: Record<string, { text: string; action: { label: string; href: string } }> = {
  cancelled: { text: 'Discogs was not connected. If your collection is public, your username is enough.', action: LOG_IN },
  failed: { text: 'Connecting to Discogs did not work. Please try again.', action: LOG_IN },
  expired: { text: 'Your Discogs connection is no longer valid. Log in again to see your own collection.', action: LOG_IN },
  private: { text: 'This collection is no longer public on Discogs, so we cannot show it without a login.', action: LOG_IN },
  'logged-out': { text: 'You are logged out here, but Vinyl Pulse still has access to your Discogs account until you remove it there.', action: REMOVE_ACCESS },
};

/** Tells what happened to a login or a public collection, from the ?auth= we redirect to. */
export function AuthMessage() {
  const message = MESSAGES[useSearchParams().get('auth') ?? ''];
  if (!message) return null;
  const { text, action } = message;

  return (
    <div role="status" className="mb-11 p-6 rounded-xl bg-surface-container-high flex flex-col md:flex-row md:items-center justify-between gap-4">
      <p className="font-body italic text-lg text-on-surface">{text}</p>
      <div className="flex items-center gap-6 shrink-0 font-label font-bold uppercase text-xs tracking-widest">
        <a href={action.href} className="inline-flex items-center text-primary hover:text-primary-fixed transition-colors">{action.label}</a>
        <Link href="/" replace className="inline-flex items-center text-on-surface-variant/60 hover:text-on-surface transition-colors">Dismiss</Link>
      </div>
    </div>
  );
}
