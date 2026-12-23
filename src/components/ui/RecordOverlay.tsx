"use client";

import React from 'react';
import Image from 'next/image';
import { Dialog } from './Dialog';
import { LightweightRelease } from './RecentGrid';
import { PriceSuggestion } from '@/lib/discogs';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import { enqueueDiscogsRequest } from '@/lib/clientRateLimiter';
import { formatPrice } from '@/lib/format';

export function RecordOverlay({ release, onClose }: { release: LightweightRelease, onClose: () => void }) {
  const { vaultPrices, vaultMetadata } = useDiscogsSync();
  const id = release.releaseId ?? release.id;
  // The vault scan may have found the price already. Otherwise look it up now.
  const scanned = vaultPrices[id];
  const isScanned = !!scanned;
  const [lookup, setLookup] = React.useState<{ id: number; price: PriceSuggestion | null } | null>(null);
  const found = lookup?.id === id ? lookup : null;
  const price = scanned ?? found?.price;
  const isLoadingPrice = !scanned && !found;
  const details = vaultMetadata[id];

  React.useEffect(() => {
    if (isScanned) return;
    enqueueDiscogsRequest(() => fetch(`/api/discogs/price/${id}`))
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null)
      .then(price => setLookup({ id, price }));
  }, [id, isScanned]);

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return (
    <Dialog label={`${release.artist}: ${release.title}`} onClose={onClose} className="flex items-start sm:items-center justify-center p-4 sm:p-8 overflow-y-auto">
      {/* Animated Backdrop */}
      <div 
        className="fixed inset-0 bg-black/80 backdrop-blur-xl transition-opacity animate-in fade-in duration-500"
        onClick={onClose}
      />
      
      <div className="relative w-full max-w-4xl z-10 flex flex-col md:flex-row bg-surface-container-lowest rounded-xs overflow-hidden shadow-2xl animate-in zoom-in-95 fade-in duration-300 my-auto">
        {/* Close Button */}
        <button 
          onClick={onClose}
          aria-label="Close overlay"
          className="absolute top-4 right-4 z-20 w-10 h-10 flex items-center justify-center rounded-full bg-black/20 hover:bg-black/40 text-on-surface transition-colors backdrop-blur-md"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        {/* Hero Section: Cover Art */}
        <div className="w-full md:w-1/2 relative flex flex-col items-center justify-center bg-[#090909]">
          <div className="w-full aspect-square relative group">
            {release.imageUrl ? (
              <Image 
                src={release.imageUrl} 
                alt={release.title} 
                className="object-cover object-center"
                fill
                sizes="(max-width: 768px) 100vw, 450px"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-surface-container">
                <span className="material-symbols-outlined text-outline text-8xl opacity-20 text-on-surface">album</span>
              </div>
            )}
            {/* Vinyl Shine Overlay */}
            <div className="absolute inset-0 bg-linear-to-tr from-transparent via-white/5 to-transparent pointer-events-none mix-blend-overlay"></div>
          </div>
        </div>

        {/* Content Section: Insights */}
        <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center bg-surface-container-lowest">
          <div className="mb-8">
            <span className="font-headline font-bold uppercase text-[10px] tracking-[0.3em] text-primary mb-2 block">RECORD INSIGHTS</span>
            <h2 className="font-headline font-black text-4xl md:text-5xl uppercase tracking-tighter leading-none text-on-surface mb-2">
              {release.title}
            </h2>
            <p className="font-body italic text-2xl text-secondary">
              {release.artist}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-y-6 gap-x-8 mb-10">
            <div>
              <p className="font-headline font-bold uppercase text-[10px] text-on-surface-variant/60 tracking-widest mb-1">RELEASE YEAR</p>
              <p className="font-headline font-black text-xl text-on-surface">{release.year || 'Unknown'}</p>
            </div>
            <div>
              <p className="font-headline font-bold uppercase text-[10px] text-on-surface-variant/60 tracking-widest mb-1">LABEL</p>
              <p className="font-headline font-black text-lg text-on-surface line-clamp-2 leading-tight">{release.label}</p>
              <p className="font-body italic text-xs text-on-surface-variant">{release.catno}</p>
            </div>
            <div className="col-span-2">
              <p className="font-headline font-bold uppercase text-[10px] text-on-surface-variant/60 tracking-widest mb-1">FORMAT</p>
              <p className="font-body italic text-sm text-on-surface leading-snug">{release.formats}</p>
            </div>
            <div>
              <p className="font-headline font-bold uppercase text-[10px] text-on-surface-variant/60 tracking-widest mb-1">ADDED TO CRATE</p>
              <p className="font-body italic text-sm text-on-surface">{formatDate(release.dateAdded)}</p>
            </div>
          </div>

          <div className="mb-10">
            <p className="font-headline font-bold uppercase text-[10px] text-on-surface-variant/60 tracking-widest mb-3">GENRES & STYLES</p>
            <div className="flex flex-wrap gap-2">
              {release.genres.map(g => (
                <span key={g} className="px-3 py-1 bg-primary/15 text-primary font-headline font-bold text-[10px] uppercase tracking-widest rounded-xs">
                  {g}
                </span>
              ))}
              {release.styles.slice(0, 4).map(s => (
                <span key={s} className="px-3 py-1 bg-surface-container-high text-on-surface-variant font-body italic text-[10px] rounded-xs">
                  {s}
                </span>
              ))}
            </div>
          </div>
          <div className="mb-10 p-4 rounded-xl bg-surface-container-low">
            <p className="font-headline font-bold uppercase text-[10px] text-primary/60 tracking-widest mb-4">MARKET INSIGHTS (SUGGESTED)</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col">
                <span className="font-headline font-bold text-[8px] text-on-surface-variant/40 tracking-widest uppercase mb-1">Mint (M)</span>
                {isLoadingPrice ? (
                  <div className="h-6 w-16 bg-white/5 animate-pulse rounded-xs" />
                ) : (
                  <span className="font-headline font-black text-xl text-primary">
                    {price?.mint ? formatPrice(price.mint, price.currency) : 'N/A'}
                  </span>
                )}
              </div>
              <div className="flex flex-col">
                <span className="font-headline font-bold text-[8px] text-on-surface-variant/40 tracking-widest uppercase mb-1">Near Mint (NM)</span>
                {isLoadingPrice ? (
                  <div className="h-6 w-16 bg-white/5 animate-pulse rounded-xs" />
                ) : (
                  <span className="font-headline font-black text-xl text-secondary">
                    {price?.nearMint ? formatPrice(price.nearMint, price.currency) : 'N/A'}
                  </span>
                )}
              </div>
            </div>
            {details?.lowest_price && (
              <p className="mt-4 font-body italic text-base text-on-surface-variant">For sale from {formatPrice(details.lowest_price, details.currency)}</p>
            )}
          </div>

          <div className="mt-auto flex flex-col sm:flex-row gap-4">
            <a 
              href={`https://www.discogs.com/release/${release.releaseId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 px-8 py-4 bg-primary text-black font-headline font-black uppercase text-xs tracking-widest rounded-xs text-center hover:bg-primary/90 transition-all active:scale-[0.98] group flex items-center justify-center gap-2"
            >
              EXPLORE ON DISCOGS
              <span className="material-symbols-outlined text-lg group-hover:translate-x-1 transition-transform">open_in_new</span>
            </a>
            <button 
              onClick={onClose}
              className="px-8 py-4 bg-surface-container-high text-on-surface-variant font-headline font-bold uppercase text-xs tracking-widest rounded-xs hover:bg-surface-bright transition-all active:scale-[0.98]"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
