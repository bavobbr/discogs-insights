"use client";

import { useDiscogsSync } from '@/context/DiscogsSyncContext';

const count = (n: number) => n.toLocaleString('en-US');

/** Tells owners of a very large collection that it is cut off (see DEV_LIMIT), so the numbers make sense. */
export function PartialNote() {
  const { isAuthReady, totalItems, sizeOnDiscogs } = useDiscogsSync();
  if (!isAuthReady || totalItems >= sizeOnDiscogs) return null;

  return (
    <aside role="note" aria-label="Part of the collection" className="mb-11 px-6 py-3 rounded-xl bg-surface-container-high text-left">
      <p className="font-body italic text-lg text-on-surface leading-snug">
        This is based on the newest {count(totalItems)} of {count(sizeOnDiscogs)} records. Looking up more would take hours.
      </p>
    </aside>
  );
}
