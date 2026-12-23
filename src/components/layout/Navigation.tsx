"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import { trackLogout } from '@/lib/analytics';
import { AboutSheet } from './AboutSheet';

export function TopAppBar() {
  const pathname = usePathname();
  const {
    isSyncing, progress, startSync, syncedCount, totalItems,
    isSyncingVault, vaultScannedCount, vaultTotalCount,
    isSyncingMasters, masterSyncedCount, masterTotalCount,
    user, logout
  } = useDiscogsSync();

  const isAnySyncing = isSyncing || isSyncingVault || isSyncingMasters;
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);

  // The account menu closes when the user clicks or tabs to anything else
  useEffect(() => {
    if (!isProfileOpen) return;
    const closeIfOutside = (e: Event) => {
      if (!profileRef.current?.contains(e.target as Node)) setIsProfileOpen(false);
    };
    document.addEventListener('pointerdown', closeIfOutside);
    document.addEventListener('focusin', closeIfOutside);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      document.removeEventListener('focusin', closeIfOutside);
    };
  }, [isProfileOpen]);

  const handleProfileKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape' || !isProfileOpen) return;
    setIsProfileOpen(false);
    profileRef.current?.querySelector('button')?.focus();
  };

  const handleRefresh = () => {
    startSync({ force: true });
  };

  const getDesktopNavClass = (path: string, colorCode: string) => {
    const isActive = pathname === path;
    
    let hoverClass = "hover:text-primary hover:bg-primary/10 hover:shadow-[0_0_15px_rgba(255,79,0,0.15)]";
    
    if (colorCode === 'teal') {
      hoverClass = "hover:text-[#76D6D5] hover:bg-[#76D6D5]/10 hover:shadow-[0_0_15px_rgba(118,214,213,0.15)]";
    } else if (colorCode === 'yellow') {
      hoverClass = "hover:text-[#E5C158] hover:bg-[#E5C158]/10 hover:shadow-[0_0_15px_rgba(229,193,88,0.15)]";
    } else if (colorCode === 'purple') {
      hoverClass = "hover:text-[#A855F7] hover:bg-[#A855F7]/10 hover:shadow-[0_0_15px_rgba(168,85,247,0.15)]";
    }

    const baseClass = "px-3 2xl:px-5 py-2 rounded-xs transition-all duration-300 font-headline font-bold text-[10px] uppercase tracking-widest 2xl:tracking-[0.2em] whitespace-nowrap active:scale-95 inline-flex items-center justify-center";
    
    if (isActive) {
      return `${baseClass} text-[#E5E2E1] ${hoverClass} cursor-default`;
    }
    return `${baseClass} text-[#E5E2E1]/50 ${hoverClass}`;
  };

  return (
    <>
    <header className="fixed top-0 w-full z-50 bg-[#131313]/80 backdrop-blur-xl">
      <a
        href="#content"
        className="absolute left-4 top-3 z-10 px-6 inline-flex items-center rounded-xs bg-surface-bright text-on-surface font-label font-bold uppercase text-xs tracking-widest not-focus:-translate-y-24"
      >
        Skip to content
      </a>
      <div className="max-w-(--breakpoint-2xl) mx-auto flex justify-between items-center px-6 py-3">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-8 h-8 flex items-center justify-center bg-primary rounded-xs transform rotate-45 shadow-lg group-hover:scale-105 transition-transform">
               <span className="material-symbols-outlined text-surface text-xl -rotate-45 font-bold">graphic_eq</span>
            </div>
            <h1 className="text-xl font-black tracking-tighter text-[#E5E2E1] uppercase font-headline whitespace-nowrap">VINYL PULSE</h1>
          </Link>
          
          <nav className="hidden xl:flex items-center gap-1 h-8">
            <Link href="/" className={getDesktopNavClass("/", "primary")}>
               Collection
            </Link>
            <Link href="/genre" className={getDesktopNavClass("/genre", "teal")}>
               Genre Matrix
            </Link>
            <Link href="/artists" className={getDesktopNavClass("/artists", "teal")}>
               Top Artists
            </Link>
            <Link href="/decades" className={getDesktopNavClass("/decades", "yellow")}>
               Decade Heatmap
            </Link>
            <Link href="/then-and-now" className={getDesktopNavClass("/then-and-now", "yellow")}>
               Then & Now
            </Link>
            <Link href="/vault" className={getDesktopNavClass("/vault", "purple")}>
               The Vault
            </Link>
            <Link href="/persona" className={getDesktopNavClass("/persona", "primary")}>
               Persona Profile
            </Link>
          </nav>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="hidden lg:flex items-center gap-4">
            {user && (
              <button
                onClick={handleRefresh}
                disabled={isAnySyncing}
                title="Force Refresh Collection"
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xs bg-surface-container-high hover:bg-surface-bright active:scale-95 transition-all group ${isAnySyncing ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <span className={`material-symbols-outlined text-sm ${isAnySyncing ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-500'}`}>sync</span>
                <span className="text-[10px] font-bold text-on-surface uppercase tracking-widest">Refresh</span>
              </button>
            )}
          </div>

          <button
            onClick={() => setIsAboutOpen(true)}
            title="About Vinyl Pulse"
            aria-label="About Vinyl Pulse"
            className="w-8 h-8 flex items-center justify-center rounded-xs text-[#E5E2E1]/40 hover:text-[#E5E2E1]/80 hover:bg-white/5 transition-all active:scale-90"
          >
            <span className="material-symbols-outlined text-lg">info</span>
          </button>

          <div ref={profileRef} onKeyDown={handleProfileKeyDown} className="relative">
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              aria-label="Account"
              aria-expanded={isProfileOpen}
              className="w-8 h-8 rounded-xs bg-surface-container-high overflow-hidden transition-all relative group"
            >
              {user ? (
                <div className="w-full h-full bg-primary/20 group-hover:bg-primary/30 transition-colors flex items-center justify-center text-primary font-bold text-xs">
                  {user.username.substring(0, 2).toUpperCase()}
                </div>
              ) : (
                <div className="w-full h-full bg-surface-container-highest flex items-center justify-center text-[#E5E2E1]/50 group-hover:text-primary transition-colors">
                  <span className="material-symbols-outlined text-lg">person</span>
                </div>
              )}
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-surface-container-high rounded-xl shadow-[0_20px_40px_rgba(0,0,0,0.4)] p-2 animate-in fade-in slide-in-from-top-2">
                {user ? (
                  <>
                    <div className="px-4 py-3 mb-2 rounded-lg bg-surface-container-low">
                      <p className="text-[10px] text-[#E5E2E1]/50 uppercase tracking-widest font-bold">Authenticated as</p>
                      <p className="text-sm font-headline font-bold text-primary truncate">{user.username}</p>
                    </div>
                    <button 
                      onClick={() => { trackLogout(); logout(); }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left text-xs font-bold text-[#E5E2E1]/70 hover:text-on-surface hover:bg-surface-bright rounded-xs transition-all"
                    >
                      <span className="material-symbols-outlined text-sm">logout</span>
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <div className="px-4 py-3 mb-2 rounded-lg bg-surface-container-low">
                      <p className="text-xs font-bold text-[#E5E2E1]">Guest Mode</p>
                      <p className="text-[10px] text-[#E5E2E1]/50 leading-tight mt-1">Viewing default library. Connect your own Discogs for personalized insights.</p>
                    </div>
                    {/* A plain link: <Link> prefetches, which would start a Discogs login just by opening this menu */}
                    <a
                      href="/api/auth/login"
                      className="flex items-center gap-3 px-4 py-3 text-left bg-primary hover:bg-primary/90 text-surface rounded-xs transition-all"
                    >
                      <span className="material-symbols-outlined text-sm font-bold">link</span>
                      <span className="text-xs font-black uppercase tracking-wider">Connect Discogs</span>
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sync strip: below the menu, so progress never takes space from the links */}
      {isAnySyncing && (
        <div className="bg-surface-container-low/60">
          <div className="max-w-(--breakpoint-2xl) mx-auto px-6 py-1.5 flex items-center gap-3">
            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
            <span className="font-headline font-bold text-[9px] uppercase tracking-widest text-on-surface-variant truncate">
              {isSyncing
                ? `Loading collection · ${syncedCount} / ${totalItems} records`
                : isSyncingMasters
                ? `Enriching release dates · ${masterSyncedCount} / ${masterTotalCount}`
                : `Scanning vault · ${vaultScannedCount} / ${vaultTotalCount}`}
            </span>
            <div className="flex-1 h-0.5 bg-surface-container-highest rounded-full overflow-hidden min-w-[40px]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${isSyncing ? 'bg-primary' : isSyncingMasters ? 'bg-secondary' : 'bg-[#A855F7]'}`}
                style={{
                  width: `${isSyncing
                    ? progress
                    : isSyncingMasters
                    ? (masterTotalCount > 0 ? (masterSyncedCount / masterTotalCount) * 100 : 0)
                    : (vaultTotalCount > 0 ? (vaultScannedCount / vaultTotalCount) * 100 : 0)}%`
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* The Pulse Line (Global Progress indicator) */}
      <div className="absolute bottom-0 left-0 w-full h-px bg-transparent overflow-hidden">
        {isAnySyncing && (
          <div
            className="h-full bg-linear-to-r from-transparent via-primary to-transparent shadow-[0_0_8px_rgba(255,79,0,0.8)] transition-all duration-500 ease-out"
            style={{
              width: `${progress || (isSyncingMasters ? (masterSyncedCount / Math.max(1, masterTotalCount)) * 100 : 0) || (isSyncingVault ? (vaultScannedCount / Math.max(1, vaultTotalCount)) * 100 : 0)}%`,
              transform: `translateX(${-100 + (progress || (isSyncingMasters ? (masterSyncedCount / Math.max(1, masterTotalCount)) * 100 : 0) || (isSyncingVault ? (vaultScannedCount / Math.max(1, vaultTotalCount)) * 100 : 0))}%)`
            }}
          />
        )}
      </div>
    </header>
    {/* Where "Skip to content" leads: every page renders its content after this bar */}
    <div id="content" tabIndex={-1} className="outline-none" />
    {isAboutOpen && <AboutSheet onClose={() => setIsAboutOpen(false)} />}
    </>
  );
}

export function BottomNavBar() {
  const pathname = usePathname();

  const getNavClass = (path: string) => {
    const isActive = pathname === path;
    if (isActive) {
      return "min-w-10 sm:min-w-11 flex flex-col items-center gap-1 text-[#76D6D5] sm:scale-110 active:scale-90 transition-transform duration-200";
    }
    return "min-w-10 sm:min-w-11 flex flex-col items-center gap-1 text-[#E5E2E1]/50 hover:text-[#FF4F00] transition-colors duration-300";
  };

  const getIconStyle = (path: string) => {
    return pathname === path ? { fontVariationSettings: "'FILL' 1" } : {};
  };

  return (
    <nav className="xl:hidden fixed bottom-0 w-full flex justify-around items-center h-20 px-1 sm:px-8 pb-safe bg-surface-container-high/90 backdrop-blur-2xl z-50 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
      <Link href="/" className={getNavClass("/")}>
        <span className="material-symbols-outlined" style={getIconStyle("/")}>grid_view</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">COLLECTION</span>
      </Link>
      <Link href="/genre" className={getNavClass("/genre")}>
        <span className="material-symbols-outlined" style={getIconStyle("/genre")}>pie_chart</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">GENRE</span>
      </Link>
      <Link href="/artists" className={getNavClass("/artists")}>
        <span className="material-symbols-outlined" style={getIconStyle("/artists")}>person</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">ARTISTS</span>
      </Link>
      <Link href="/decades" className={getNavClass("/decades")}>
        <span className="material-symbols-outlined" style={getIconStyle("/decades")}>layers</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">DECADES</span>
      </Link>
      <Link href="/then-and-now" className={getNavClass("/then-and-now")}>
        <span className="material-symbols-outlined" style={getIconStyle("/then-and-now")}>history</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">THEN/NOW</span>
      </Link>
      <Link href="/vault" className={getNavClass("/vault")}>
        <span className="material-symbols-outlined" style={getIconStyle("/vault")}>lock</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">THE VAULT</span>
      </Link>
      <Link href="/persona" className={getNavClass("/persona")}>
        <span className="material-symbols-outlined" style={getIconStyle("/persona")}>analytics</span>
        <span className="font-headline font-bold uppercase text-[8px] tracking-wide sm:tracking-widest whitespace-nowrap">PERSONA</span>
      </Link>
    </nav>
  );
}
