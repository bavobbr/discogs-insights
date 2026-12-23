"use client";

import { useMemo, useState } from 'react';
import type { DiscogsRelease } from '@/lib/discogs';
import { getAnniversaries, getCovers } from '@/lib/timeline';
import { CoverMosaic } from '@/components/ui/CoverMosaic';

interface AnniversariesProps {
  releases: DiscogsRelease[];
  masterYears: Record<number, number>;
  onOpen: (releases: DiscogsRelease[], subtitle: string) => void;
}

const NOVEMBER = 10;

export function Anniversaries({ releases, masterYears, onOpen }: AnniversariesProps) {
  const [thisYear] = useState(() => new Date().getFullYear());
  // At the end of the year, the next one is more interesting
  const [year, setYear] = useState(() => (new Date().getMonth() >= NOVEMBER ? thisYear + 1 : thisYear));
  const anniversaries = useMemo(() => getAnniversaries(releases, masterYears, year), [releases, masterYears, year]);

  return (
    <section aria-label="Anniversaries">
      <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
        <div>
          <h3 className="font-headline font-black text-3xl sm:text-4xl lg:text-5xl uppercase tracking-tighter leading-none">Anniversaries</h3>
          <p className="font-body italic text-lg text-on-surface-variant mt-2">Music in your crates with a round birthday to celebrate</p>
        </div>
        <div className="flex gap-1 p-1 rounded-xs bg-surface-container-lowest">
          {[thisYear, thisYear + 1].map(option => (
            <button
              key={option}
              onClick={() => setYear(option)}
              aria-pressed={option === year}
              className={`px-5 rounded-xs font-label font-bold text-xs tracking-widest transition-colors ${option === year ? 'bg-surface-bright text-on-surface' : 'text-on-surface/50 hover:text-primary'}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {anniversaries.length === 0 ? (
        <p className="py-16 px-6 text-center rounded-xl bg-surface-container-lowest font-body italic text-on-surface-variant/70">
          No round birthdays in {year}.
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {anniversaries.map(({ age, year: from, releases: found }) => (
            <button
              key={age}
              onClick={() => onOpen(found, `${age} years in ${year}`)}
              className="group relative aspect-square overflow-hidden rounded-xs text-left bg-surface-container-low active:scale-95 transition-transform even:translate-y-6"
            >
              <CoverMosaic covers={getCovers(found, 4)} sizes="(max-width: 768px) 25vw, 140px" className="opacity-60 mix-blend-luminosity group-hover:mix-blend-normal group-hover:opacity-100" />
              <span className="absolute inset-0 bg-linear-to-t from-surface via-surface/60 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-4 md:p-5">
                <span className="block font-headline font-black text-6xl lg:text-7xl tracking-tighter leading-[0.85] text-tertiary">{age}</span>
                <span className="block mt-2 font-label font-bold uppercase text-[10px] tracking-widest text-on-surface">Years · {from}</span>
                <span className="block font-body italic text-sm text-on-surface-variant">{found.length} {found.length === 1 ? 'record' : 'records'}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
