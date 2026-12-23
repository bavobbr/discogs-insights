"use client";

import React, { useEffect, useRef, useMemo } from 'react';
import Image from 'next/image';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import type { DiscogsRelease } from '@/lib/discogs';
import { CHECK_ABOVE, getCollectionTotal, getValue, needsPriceCheck } from '@/lib/value';
import { formatPrice } from '@/lib/format';
import { VaultPedestal } from '@/components/visualizations/VaultPedestal';
import { RecordOverlay } from '@/components/ui/RecordOverlay';
import { DemoNote } from '@/components/ui/DemoNote';
import { PartialNote } from '@/components/ui/PartialNote';
import { DEMO_OWNER } from '@/lib/demo';
import { toLightweight } from '@/components/ui/RecentGrid';
import { ImprintAnalytics } from '@/components/analytics/ImprintAnalytics';
import { pressable } from '@/lib/pressable';
import { trackVaultScanComplete, trackVaultRecordOpen } from '@/lib/analytics';

export function VaultClient() {
  const {
    releases,
    vaultMetadata,
    vaultPrices,
    isSyncingVault,
    syncVaultData,
    isSyncing,
    vaultScannedCount,
    vaultTotalCount,
    startSync,
    isAuthReady,
  } = useDiscogsSync();
  const [selectedRelease, setSelectedRelease] = React.useState<DiscogsRelease | null>(null);
  const vaultScannedRef = useRef(false);
  const attemptedRef = useRef(new Set<number>());

  // Ensure releases are loaded (mirrors pattern used by Dashboard/Genre/Decades)
  useEffect(() => {
    if (isAuthReady) {
      startSync();
    }
  }, [isAuthReady, startSync]);

  // The vault is about releases, so several copies of the same one are scanned and ranked once
  const uniqueReleases = useMemo(() => [...new Map(releases.map(r => [r.id, r])).values()], [releases]);

  // Trigger a full collection scan for the vault
  useEffect(() => {
    // Only start the Vault sync once the main collection sync is finished (!isSyncing)
    if (!isAuthReady || isSyncing || isSyncingVault) return;
    // Try each record once per visit: one that keeps failing must not restart the scan forever
    const isKnown = (id: number) => vaultMetadata[id] && (vaultPrices[id] || !needsPriceCheck(vaultMetadata[id]));
    const missing = uniqueReleases.filter(r => !isKnown(r.id) && !attemptedRef.current.has(r.id));
    if (missing.length === 0) return;
    missing.forEach(r => attemptedRef.current.add(r.id));
    syncVaultData(uniqueReleases.map(r => r.id));
  }, [uniqueReleases, isAuthReady, isSyncing, isSyncingVault, syncVaultData, vaultMetadata, vaultPrices]);

  useEffect(() => {
    if (!isSyncingVault && vaultTotalCount > 0 && !vaultScannedRef.current) {
      vaultScannedRef.current = true;
      trackVaultScanComplete(vaultTotalCount);
    }
  }, [isSyncingVault, vaultTotalCount]);

  // Every copy counts, also the second one of the same release
  const total = useMemo(() => getCollectionTotal(releases, vaultMetadata, vaultPrices), [releases, vaultMetadata, vaultPrices]);

  const isPriceChecked = total.currency === CHECK_ABOVE.currency;

  // Derived Categories
  const grails = useMemo(() => {
    return uniqueReleases
      .map(release => ({ release, value: getValue(vaultMetadata[release.id], vaultPrices[release.id]) }))
      .filter(({ release, value }) => value || release.rating === 5)
      .sort((a, b) => (b.value?.amount ?? 0) - (a.value?.amount ?? 0) || (b.release.rating || 0) - (a.release.rating || 0))
      .slice(0, 11);
  }, [uniqueReleases, vaultMetadata, vaultPrices]);

  const mostCoveted = useMemo(() => {
    return uniqueReleases
      .filter(c => vaultMetadata[c.id])
      .sort((a, b) => {
        const d_a = vaultMetadata[a.id];
        const d_b = vaultMetadata[b.id];
        const ratioA = d_a.community.want / Math.max(1, d_a.community.have);
        const ratioB = d_b.community.want / Math.max(1, d_b.community.have);
        return ratioB - ratioA;
      })
      .slice(0, 8);
  }, [uniqueReleases, vaultMetadata]);

  const hiddenGems = useMemo(() => {
    const grailIds = new Set(grails.map(({ release }) => release.id));
    return uniqueReleases
      .filter(c => !grailIds.has(c.id) && c.rating === 5)
      .sort((a, b) => {
        const haveA = vaultMetadata[a.id]?.community.have || 999999;
        const haveB = vaultMetadata[b.id]?.community.have || 999999;
        return haveA - haveB; // Lower "have" count = more of a "gem"
      })
      .slice(0, 8);
  }, [uniqueReleases, grails, vaultMetadata]);

  const openRelease = (release: DiscogsRelease, section: string) => {
    setSelectedRelease(release);
    trackVaultRecordOpen(section);
  };

  return (
    <main className="pt-28 pb-32 px-6 min-h-screen max-w-6xl mx-auto bg-[#090909] text-on-surface">
      <DemoNote text={`These are ${DEMO_OWNER}'s grails.`} action="Find yours" />
      <PartialNote />
      {/* Header */}
      <section className="mb-20 text-center">
        <span className="font-headline font-bold uppercase text-[10px] tracking-[0.5em] text-primary mb-4 block animate-in fade-in slide-in-from-bottom-4 duration-700">PRIVATE ARCHIVE</span>
        <h1 className="text-6xl lg:text-8xl font-black font-headline tracking-tighter uppercase leading-none mb-6 animate-in fade-in slide-in-from-bottom-8 duration-1000">
           The Vault
        </h1>
        
        {total.count > 0 && (
          <div role="region" aria-label="Collection total" className="mt-12">
            <span className="font-label font-bold uppercase text-[10px] tracking-widest text-tertiary">What the cheapest copies cost today</span>
            <p className="mt-2 font-headline font-black text-5xl lg:text-7xl tracking-tighter leading-none text-tertiary tabular-nums">
              {formatPrice(total.amount, total.currency, { round: true })}
            </p>
            <p className="mt-4 mx-auto max-w-md font-body italic text-lg text-on-surface-variant leading-snug">
              The cheapest copy for sale on Discogs, for {total.count} of {releases.length} records{isSyncingVault && ' so far'}.
              {isPriceChecked && ' Prices that look too high count for less.'}
            </p>
          </div>
        )}

        {/* Progress Header / Integrity Meter — only shown while scanning */}
        {isSyncingVault && (
          <div className="max-w-xl mx-auto mt-12 p-6 rounded-xl bg-surface-container-low">
             <div className="flex justify-between items-center mb-4">
                <span className="font-headline font-bold text-[10px] tracking-[0.2em] text-on-surface-variant uppercase">Archive Integrity</span>
                <span className="font-headline font-black text-sm text-primary">
                   {vaultTotalCount > 0 ? Math.round((vaultScannedCount / vaultTotalCount) * 100) : 0}%
                </span>
             </div>

             <div className="w-full h-1 bg-surface-container-highest rounded-full overflow-hidden relative">
                <div
                  className="absolute top-0 left-0 h-full bg-primary transition-all duration-700 ease-out shadow-[0_0_12px_rgba(255,79,0,0.5)]"
                  style={{ width: `${vaultTotalCount > 0 ? (vaultScannedCount / vaultTotalCount) * 100 : 0}%` }}
                />
                <div className="absolute top-0 left-0 w-full h-full bg-linear-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
             </div>

             <div className="mt-4 flex justify-between items-center text-[10px] font-headline font-bold uppercase tracking-widest text-on-surface-variant/60">
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                   Decrypting Records...
                </div>
                <span>{vaultScannedCount} / {vaultTotalCount} Records</span>
             </div>
          </div>
        )}
      </section>

      {/* The Grails Section - Focus 3 */}
      <section className="mb-32">
        <div className="flex items-center gap-4 mb-16 px-4">
          <div className="h-px flex-1 bg-linear-to-r from-transparent to-primary/30" />
          <h2 className="font-headline font-black text-2xl uppercase tracking-widest text-primary">The Grails</h2>
          <div className="h-px flex-1 bg-linear-to-l from-transparent to-primary/30" />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-16 md:gap-8 px-4 lg:px-12 mb-20">
          {grails.slice(0, 3).map(({ release, value }, i) => (
              <VaultPedestal 
                key={release.id} 
                release={release} 
                rank={i + 1}
                details={vaultMetadata[release.id]}
                value={value}
                variant="large"
                onClick={() => openRelease(release, 'grails_top3')}
              />
            ))}
          </div>

          {grails.length > 3 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-12 px-4 lg:px-24">
              {grails.slice(3, 11).map(({ release, value }, i) => (
                <VaultPedestal
                  key={release.id}
                  release={release}
                  rank={i + 4}
                  details={vaultMetadata[release.id]}
                  value={value}
                  variant="small"
                  onClick={() => openRelease(release, 'grails')}
                />
              ))}
            </div>
          )}
        </section>

        {/* Rarity & Demand Matrix */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-16 mb-32">
           {/* Most Coveted - High Want/Have Ratio */}
           <div className="bg-surface-container-low p-8 rounded-xl">
              <div className="flex justify-between items-center mb-8">
                  <h3 className="font-headline font-black text-xl uppercase tracking-tighter text-secondary">Most Coveted</h3>
                  <span className="font-headline font-semibold text-[10px] text-secondary/60 tracking-widest uppercase italic">WANT/HAVE RATIO</span>
              </div>
              
              <div className="space-y-6">
                  {isSyncingVault && mostCoveted.length === 0 ? (
                    <div className="py-20 text-center opacity-40 italic font-body">Scanning archives...</div>
                  ) : (
                    mostCoveted.map((c) => {
                      const d = vaultMetadata[c.id];
                      const ratio = d ? (d.community.want / d.community.have).toFixed(1) : '?';
                      return (
                        <div key={c.id} className="flex items-center gap-6 group cursor-pointer" {...pressable(() => openRelease(c, 'most_coveted'))}>
                          <div className="w-16 h-16 relative shrink-0 bg-surface-container overflow-hidden rounded-xs group-hover:scale-105 transition-transform">
                             {c.basic_information.cover_image && (
                               <Image 
                                 src={c.basic_information.cover_image} 
                                 alt="" 
                                 fill
                                 sizes="64px"
                                 className="object-cover opacity-60 group-hover:opacity-100 transition-opacity" 
                               />
                             )}
                          </div>
                        <div className="flex-1 min-w-0">
                           <p className="font-headline font-bold text-sm uppercase truncate text-on-surface">{c.basic_information.title}</p>
                           <p className="font-body text-xs italic text-on-surface-variant truncate">{c.basic_information.artists[0]?.name}</p>
                        </div>
                        <div className="text-right">
                           <p className="font-headline font-black text-xl text-secondary">{ratio}x</p>
                           <p className="font-headline font-bold text-[8px] text-secondary/40 tracking-widest leading-none">DEMAND</p>
                        </div>
                      </div>
                    );
                  })
                )}
            </div>
         </div>

         {/* Hidden Gems - High Rating, Low Have */}
         <div className="bg-surface-container-low p-8 rounded-xl">
            <div className="flex justify-between items-center mb-8">
                <h3 className="font-headline font-black text-xl uppercase tracking-tighter text-tertiary">Hidden Gems</h3>
                <span className="font-headline font-semibold text-[10px] text-tertiary/60 tracking-widest uppercase italic">RARE PERSONAL FAVORITES</span>
            </div>
            <div className="space-y-6">
                {hiddenGems.length > 0 ? (
                  hiddenGems.map(c => (
                    <div key={c.id} className="flex items-center gap-3 group cursor-pointer" {...pressable(() => openRelease(c, 'hidden_gems'))}>
                      <div className="w-10 h-10 sm:w-16 sm:h-16 relative shrink-0 bg-surface-container overflow-hidden rounded-xs group-hover:scale-105 transition-transform">
                         {c.basic_information.cover_image && (
                           <Image
                             src={c.basic_information.cover_image}
                             alt=""
                             fill
                             sizes="64px"
                             className="object-cover opacity-40 group-hover:opacity-80 transition-opacity"
                           />
                         )}
                      </div>
                      <div className="flex-1 min-w-0">
                         <p className="font-headline font-bold text-sm uppercase truncate text-on-surface">{c.basic_information.title}</p>
                         <p className="font-body text-xs italic text-on-surface-variant truncate">{c.basic_information.artists[0]?.name}</p>
                      </div>
                      <div className="flex gap-0.5 shrink-0">
                         {[...Array(Math.max(1, c.rating || 1))].map((_, i) => (
                           <span key={i} className="material-symbols-outlined text-[10px] leading-none text-tertiary">star</span>
                         ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center bg-surface-container-lowest rounded-xl">
                    <p className="font-body italic text-sm text-on-surface-variant/60">No hidden gems identified yet.<br/>Rate your records 5 stars to unlock this section.</p>
                  </div>
                )}
            </div>
         </div>
      </section>


       <ImprintAnalytics releases={releases} vaultMetadata={vaultMetadata} />

      {/* Detail Overlay */}
      {selectedRelease && (
        <RecordOverlay 
          release={toLightweight(selectedRelease)}
          onClose={() => setSelectedRelease(null)} 
        />
      )}
    </main>
  );
}
