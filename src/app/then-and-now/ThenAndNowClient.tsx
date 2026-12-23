"use client";

import { useEffect, useMemo, useState } from 'react';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import type { DiscogsRelease } from '@/lib/discogs';
import { analyzeJourneys, analyzeTaste, getThenAndNow } from '@/lib/timeline';
import { ThenNowHero } from '@/components/visualizations/ThenNowHero';
import { TasteShift } from '@/components/visualizations/TasteShift';
import { TimeTravellers } from '@/components/visualizations/TimeTravellers';
import { Anniversaries } from '@/components/visualizations/Anniversaries';
import { CrateDiggingOverlay } from '@/components/ui/CrateDiggingOverlay';
import { DemoNote } from '@/components/ui/DemoNote';
import { PartialNote } from '@/components/ui/PartialNote';
import { DEMO_OWNER } from '@/lib/demo';
import { RecordOverlay } from '@/components/ui/RecordOverlay';
import { toLightweight } from '@/components/ui/RecentGrid';
import { trackRecordDetailOpen } from '@/lib/analytics';

const HEADING = 'font-headline font-black text-3xl sm:text-4xl lg:text-5xl uppercase tracking-tighter leading-none';
const INTRO = 'font-body italic text-lg text-on-surface-variant mt-2 max-w-2xl leading-snug';

export function ThenAndNowClient() {
  const { releases, startSync, isAuthReady, masterYears, isSyncingMasters } = useDiscogsSync();
  const [crate, setCrate] = useState<{ releases: DiscogsRelease[]; subtitle: string } | null>(null);
  const [record, setRecord] = useState<DiscogsRelease | null>(null);

  useEffect(() => {
    if (isAuthReady) {
      startSync();
    }
  }, [isAuthReady, startSync]);

  const taste = useMemo(() => analyzeTaste(releases, masterYears), [releases, masterYears]);
  const journeys = useMemo(() => analyzeJourneys(releases, masterYears), [releases, masterYears]);
  const thenAndNow = getThenAndNow(taste);

  const openCrate = (found: DiscogsRelease[], subtitle: string) => setCrate({ releases: found, subtitle });
  const openRecord = (release: DiscogsRelease) => {
    setRecord(release);
    trackRecordDetailOpen();
  };

  return (
    <main className="pt-28 pb-32 px-6 min-h-screen max-w-6xl mx-auto">
      <DemoNote text={`You are looking at ${DEMO_OWNER}'s crates.`} action="See how your taste shifted" />
      <PartialNote />
      <section className="mb-12">
        <span className="font-headline font-bold uppercase text-[10px] tracking-widest text-primary mb-2 block">TIME MACHINE</span>
        <h2 className="text-5xl lg:text-7xl font-black font-headline tracking-tighter uppercase leading-none">Then & Now</h2>
        <p className="mt-6 font-body italic text-xl text-on-surface-variant max-w-3xl leading-tight">
          Your crates remember what you were digging for. This is how far you, and your records, have travelled.
        </p>
        {isSyncingMasters && (
          <p className="mt-4 font-body italic text-sm text-tertiary">Still looking up original release years, so the numbers below may change.</p>
        )}
      </section>

      {taste.length > 0 && (
        <>
          {thenAndNow ? (
            <ThenNowHero {...thenAndNow} onOpen={openCrate} />
          ) : (
            <p className="mb-24 p-8 rounded-xl bg-surface-container-low font-body italic text-xl text-on-surface/80">
              {taste.length === 1
                ? 'One year of digging so far. Come back next year to see how your taste has moved.'
                : 'Not enough records per year yet to compare then with now.'}
            </p>
          )}

          <section className="mb-24">
            <div className="mb-10">
              <h3 className={HEADING}>Taste Shift</h3>
              <p className={INTRO}>Each row is a year of adding records to your Discogs collection, and shows the decades that music came from.</p>
            </div>
            <TasteShift taste={taste} onOpen={openCrate} />
          </section>

          {journeys.length > 0 && (
            <section className="mb-24">
              <div className="mb-10">
                <h3 className={HEADING}>Time Travellers</h3>
                <p className={INTRO}>The years between the music and your pressing of it, for the {journeys.length} records where both are known.</p>
              </div>
              <TimeTravellers journeys={journeys} onOpenCrate={openCrate} onOpenRecord={openRecord} />
            </section>
          )}

          <Anniversaries releases={releases} masterYears={masterYears} onOpen={openCrate} />
        </>
      )}

      {crate && <CrateDiggingOverlay subtitle={crate.subtitle} releases={crate.releases} onClose={() => setCrate(null)} />}
      {record && <RecordOverlay release={toLightweight(record)} onClose={() => setRecord(null)} />}
    </main>
  );
}
