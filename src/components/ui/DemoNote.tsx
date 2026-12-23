"use client";

import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import { ConnectButton } from './ConnectButton';

/** Tells guests that this page shows the demo collection, and what it would show them of their own. */
export function DemoNote({ text, action }: { text: string; action: string }) {
  const { isAuthReady, user } = useDiscogsSync();
  if (!isAuthReady || user) return null;

  return (
    <aside role="note" aria-label="Demo collection" className="mb-11 px-6 py-3 rounded-xl bg-surface-container-high text-left flex flex-col sm:flex-row sm:items-center justify-between gap-x-8">
      <p className="font-body italic text-lg text-on-surface leading-snug pt-2 sm:pt-0">
        <span className="mr-3 px-2 py-1 rounded-xs bg-tertiary/15 font-label not-italic font-bold uppercase text-[10px] tracking-widest text-tertiary align-middle">Demo</span>
        {text}
      </p>
      <ConnectButton className="group shrink-0 inline-flex items-center gap-2 font-label font-bold uppercase text-xs tracking-widest text-primary hover:text-primary-fixed transition-colors">
        {action}
        <span aria-hidden className="material-symbols-outlined text-base group-hover:translate-x-1 transition-transform">arrow_forward</span>
      </ConnectButton>
    </aside>
  );
}
