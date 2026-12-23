"use client";

import Image from 'next/image';
import { type DiscogsRelease, normalizeArtistName } from '@/lib/discogs';
import { type Journey, getCovers } from '@/lib/timeline';
import { pressable } from '@/lib/pressable';

const GROUPS = [
  { label: 'Same year', note: 'Pressed the year the music came out', from: 0, to: 0 },
  { label: '1 to 9 years later', note: 'Back for a second spin', from: 1, to: 9 },
  { label: '10 to 29 years later', note: 'Rediscovered', from: 10, to: 29 },
  { label: '30+ years later', note: 'A generation apart', from: 30, to: Infinity },
];

const LONGEST_COUNT = 8;

interface TimeTravellersProps {
  journeys: Journey[];
  onOpenCrate: (releases: DiscogsRelease[], subtitle: string) => void;
  onOpenRecord: (release: DiscogsRelease) => void;
}

export function TimeTravellers({ journeys, onOpenCrate, onOpenRecord }: TimeTravellersProps) {
  // Two copies of the same pressing made the same journey
  const longest = [...new Map(journeys.map(j => [j.release.id, j])).values()].filter(j => j.gap > 0).slice(0, LONGEST_COUNT);
  const start = Math.min(...longest.map(j => j.original));
  const end = Math.max(...longest.map(j => j.pressed));
  const position = (year: number) => `${((year - start) / (end - start)) * 100}%`;

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
        {GROUPS.map(({ label, note, from, to }) => {
          const releases = journeys.filter(j => j.gap >= from && j.gap <= to).map(j => j.release);
          return (
            <button
              key={label}
              disabled={releases.length === 0}
              onClick={() => onOpenCrate(releases, label)}
              aria-label={`${label}: ${releases.length} records`}
              className="group p-5 lg:p-6 text-left rounded-xl bg-surface-container-low enabled:hover:bg-surface-container-high enabled:active:scale-95 transition-all lg:even:mt-8 lg:even:-mb-8"
            >
              <span className="block font-headline font-black text-5xl lg:text-6xl tracking-tighter leading-none text-on-surface group-enabled:group-hover:text-primary transition-colors">{releases.length}</span>
              <span className="block mt-4 font-label font-bold uppercase text-[10px] tracking-widest text-primary">{label}</span>
              <span className="block mt-1 font-body italic text-sm text-on-surface-variant/70 leading-tight">{note}</span>
            </button>
          );
        })}
      </div>

      {longest.length > 0 && (
        <div className="lg:mt-20 p-4 sm:p-8 rounded-xl bg-surface-container-lowest">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 mb-6">
            <h4 className="font-headline font-black text-xl uppercase tracking-tighter">The longest journeys</h4>
            <div className="flex gap-6 font-label font-bold uppercase text-[10px] tracking-widest text-on-surface-variant">
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-tertiary" />The music</span>
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-primary-container" />Your pressing</span>
            </div>
          </div>

          <div className="space-y-2">
            {longest.map(({ release, original, pressed, gap }) => {
              const { title, artists } = release.basic_information;
              const [cover] = getCovers([release], 1);
              return (
                <div
                  key={release.id}
                  {...pressable(() => onOpenRecord(release))}
                  className="group cursor-pointer flex items-center gap-4 sm:gap-6 p-2 sm:p-3 rounded-xs hover:bg-surface-container-high active:scale-[0.99] transition-all"
                >
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 overflow-hidden rounded-xs bg-surface-container">
                    {cover && <Image src={cover} alt="" fill sizes="64px" className="object-cover" />}
                  </div>
                  <div className="grow min-w-0 md:flex md:items-center md:gap-8">
                    <div className="md:w-56 lg:w-72 shrink-0 min-w-0">
                      <p className="font-headline font-bold text-sm uppercase truncate text-on-surface group-hover:text-primary transition-colors">{title}</p>
                      <p className="font-body italic text-xs text-on-surface-variant truncate">{artists[0] && normalizeArtistName(artists[0].name)}</p>
                    </div>
                    <div className="grow flex items-center gap-3 mt-2 md:mt-0 font-label font-bold text-[10px] tabular-nums text-on-surface-variant">
                      <span>{original}</span>
                      <div className="relative grow h-2.5 mx-1">
                        <div className="absolute top-1 h-0.5 bg-linear-to-r from-tertiary to-primary-container" style={{ left: position(original), right: `calc(100% - ${position(pressed)})` }} />
                        <div className="absolute w-2.5 h-2.5 -ml-[5px] rounded-full bg-tertiary" style={{ left: position(original) }} />
                        <div className="absolute w-2.5 h-2.5 -ml-[5px] rounded-full bg-primary-container" style={{ left: position(pressed) }} />
                      </div>
                      <span>{pressed}</span>
                    </div>
                  </div>
                  <div className="w-10 sm:w-14 shrink-0 text-right">
                    <p className="font-headline font-black text-2xl sm:text-3xl tracking-tighter leading-none text-on-surface">{gap}</p>
                    <p className="mt-1 font-label font-bold uppercase text-[8px] tracking-widest text-on-surface-variant/60">Years</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
