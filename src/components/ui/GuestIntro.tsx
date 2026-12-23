"use client";

import Image from 'next/image';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import { DEMO_OWNER } from '@/lib/demo';
import { getCovers } from '@/lib/timeline';
import { ConnectLink } from './ConnectLink';

/** Three sleeves pulled halfway out of the crate, the first one on top. */
const SLEEVES = ['left-0 top-0 z-20', 'left-[26%] top-[18%] z-10 opacity-80', 'left-[52%] top-[36%] opacity-50'];

/** Top of the homepage for guests: these are someone else's records, connect to see your own. */
export function GuestIntro() {
  const { isAuthReady, user, releases } = useDiscogsSync();
  if (!isAuthReady || user) return null;
  const covers = getCovers(releases, SLEEVES.length);

  return (
    <section aria-label="Demo collection" className="mb-20 lg:grid lg:grid-cols-12 lg:gap-12 lg:items-center">
      <div className="lg:col-span-7">
        <span className="inline-block mb-5 px-2 py-1 rounded-xs bg-tertiary/15 font-label font-bold uppercase text-[10px] tracking-widest text-tertiary">Demo collection</span>
        <h2 className="font-headline font-black text-4xl sm:text-6xl xl:text-7xl uppercase tracking-tighter leading-[0.95]">
          These are {DEMO_OWNER}&rsquo;s records. <span className="text-primary">What do yours say?</span>
        </h2>
        <p className="mt-6 font-body italic text-xl text-on-surface-variant max-w-xl leading-snug">
          Connect your Discogs account to see how your taste shifted, which of your records travelled furthest through time, and what is hiding in your vault.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3">
          <ConnectLink className="inline-flex items-center px-8 py-4 rounded-xs bg-linear-45 from-primary to-primary-container text-on-primary-fixed font-label font-black uppercase text-xs tracking-widest hover:brightness-110 active:scale-[0.98] transition">
            Connect Discogs
          </ConnectLink>
          <a href="#collection" className="inline-flex items-center font-label font-bold uppercase text-xs tracking-widest text-on-surface/60 hover:text-primary transition-colors">
            Look around first
          </a>
        </div>
        <p className="mt-6 font-body text-sm text-on-surface/60 leading-relaxed">
          Vinyl Pulse only reads your collection. You log in on Discogs itself, and can revoke access there at any time.
        </p>
      </div>

      <div aria-hidden className="hidden lg:block lg:col-span-5 relative aspect-square">
        {covers.map((cover, i) => (
          <div key={cover} className={`absolute w-[48%] aspect-square overflow-hidden rounded-xs shadow-[0_20px_40px_rgba(0,0,0,0.4)] ${SLEEVES[i]}`}>
            <Image src={cover} alt="" fill sizes="240px" className="object-cover" />
          </div>
        ))}
      </div>
    </section>
  );
}
