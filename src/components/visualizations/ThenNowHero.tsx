"use client";

import type { DiscogsRelease } from '@/lib/discogs';
import { type AddedYear, type DecadeShare, getCovers, topDecade } from '@/lib/timeline';
import { CoverMosaic } from '@/components/ui/CoverMosaic';

interface ThenNowHeroProps {
  then: AddedYear;
  now: AddedYear;
  onOpen: (releases: DiscogsRelease[], subtitle: string) => void;
}

const short = (decade: string) => decade.slice(2); // "1970s" -> "70s"

/** Two overlapping sleeves: the past in black and white, the present in color. */
export function ThenNowHero({ then, now, onOpen }: ThenNowHeroProps) {
  const before = topDecade(then);
  const after = topDecade(now);

  const sleeve = (label: string, { year, total }: AddedYear, { decade, share, releases }: DecadeShare, isNow: boolean) => (
    <button
      onClick={() => onOpen(releases, `Added in ${year} · ${decade}`)}
      className={`group relative block text-left overflow-hidden rounded-xs bg-surface-container-high shadow-[0_20px_40px_rgba(0,0,0,0.4)] active:scale-[0.98] transition-transform ${
        isNow
          ? 'w-[82%] ml-auto -mt-10 md:mt-24 md:-ml-[8%] md:w-[54%] aspect-5/4 z-10'
          : 'w-[82%] md:w-[54%] aspect-5/4'
      }`}
    >
      <CoverMosaic
        covers={getCovers(releases, 9)}
        sizes="(max-width: 768px) 28vw, 200px"
        className={isNow ? 'opacity-70 group-hover:opacity-100' : 'grayscale opacity-40 group-hover:opacity-70'}
      />
      <div className={`absolute inset-0 bg-linear-to-t ${isNow ? 'from-surface via-surface/50 to-surface/10' : 'from-surface via-surface/60 to-surface/40'}`} />
      <div className={`absolute inset-0 p-5 md:p-8 flex flex-col justify-between ${isNow ? '' : 'pb-14 md:pb-8'}`}>
        <span className={`self-start px-3 py-1.5 rounded-xs font-label font-black uppercase text-[10px] tracking-[0.3em] ${isNow ? 'bg-primary-container text-on-primary-fixed' : 'bg-surface-container-high text-on-surface'}`}>
          {label} · {year}
        </span>
        <span>
          <span className={`block font-headline font-black text-7xl sm:text-8xl lg:text-9xl tracking-tighter leading-[0.85] ${isNow ? 'text-primary' : 'text-on-surface'}`}>
            {short(decade)}
          </span>
          <span className="block mt-3 font-body italic text-base md:text-lg text-on-surface leading-tight">
            {Math.round(share * 100)}% of the {total} records you added
          </span>
        </span>
      </div>
    </button>
  );

  return (
    <section className="mb-24">
      <div className="md:flex md:items-start">
        {sleeve('Then', then, before, false)}
        {sleeve('Now', now, after, true)}
      </div>
      <p className="mt-10 font-body text-xl md:text-2xl italic text-on-surface/80 max-w-xl leading-snug">
        {before.decade === after.decade
          ? `From ${then.year} to ${now.year}, the ${short(after.decade)} stayed on top of your crates.`
          : `In ${then.year}, no decade filled your crates like the ${short(before.decade)}. By ${now.year}, it was the ${short(after.decade)}.`}
      </p>
    </section>
  );
}
