"use client";

import type { DiscogsRelease } from '@/lib/discogs';
import type { AddedYear } from '@/lib/timeline';

/** From a few records to the largest share on the chart. Skips the middle oranges, on which no text is readable. */
const STEPS = [14, 28, 45, 62, 100].map(percentage => ({
  background: `color-mix(in srgb, var(--color-primary-container) ${percentage}%, var(--color-surface-container-low))`,
  color: percentage === 100 ? 'var(--color-surface-container-lowest)' : 'var(--color-on-surface)',
}));

interface TasteShiftProps {
  taste: AddedYear[];
  onOpen: (releases: DiscogsRelease[], subtitle: string) => void;
}

/** One row per year in which records were added, one column per decade of the music. */
export function TasteShift({ taste, onOpen }: TasteShiftProps) {
  const largest = Math.max(...taste.flatMap(y => y.decades.map(d => d.share)));
  const step = (share: number) => STEPS[Math.max(0, Math.ceil((share / largest) * STEPS.length) - 1)];

  return (
    <div className="p-3 sm:p-6 lg:p-8 rounded-xl bg-surface-container-lowest">
      <table className="w-full table-fixed border-separate border-spacing-0.5 sm:border-spacing-1">
        <caption className="sr-only">Share of the records added each year, by original decade of the music</caption>
        <thead>
          <tr className="font-label font-bold uppercase text-[9px] sm:text-[10px] sm:tracking-widest text-on-surface-variant/70">
            <th scope="col" className="w-11 sm:w-24 pb-3 text-left font-bold">Added</th>
            {taste[0].decades.map(({ decade }) => (
              <th key={decade} scope="col" className="pb-3 font-bold"><span className="sr-only">{decade.slice(0, 2)}</span>{decade.slice(2)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...taste].reverse().map(({ year, total, decades }) => (
            <tr key={year}>
              <th scope="row" className="text-left pr-1">
                <span className="block font-headline font-black text-sm sm:text-xl tracking-tighter text-on-surface leading-none">{year}</span>
                <span className="block mt-1 font-body italic font-normal text-[10px] sm:text-xs text-on-surface-variant/70 leading-none">{total}<span className="hidden sm:inline"> records</span></span>
              </th>
              {decades.map(({ decade, releases, share }) => (
                <td key={decade} className="p-0">
                  {releases.length > 0 ? (
                    <button
                      onClick={() => onOpen(releases, `Added in ${year} · ${decade}`)}
                      aria-label={`${year}, ${decade}: ${releases.length} of ${total} records`}
                      title={`${releases.length} of ${total} records`}
                      className="block w-full min-w-0 h-11 sm:h-14 rounded-xs font-headline font-black text-[11px] sm:text-base tracking-tighter hover:brightness-125 active:scale-95 transition"
                      style={step(share)}
                    >
                      {Math.max(1, Math.round(share * 100))}<span className="hidden sm:inline text-[10px]">%</span>
                    </button>
                  ) : (
                    <div className="h-11 sm:h-14 rounded-xs bg-surface-container-low/50" />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
