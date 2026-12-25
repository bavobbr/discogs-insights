'use client';

import React, { useState, useEffect } from 'react';
import { useDiscogsSync } from '@/context/DiscogsSyncContext';
import { DiscogsRelease } from '@/lib/discogs';
import { TopAppBar, BottomNavBar } from '@/components/layout/Navigation';
import { CrateDiggingOverlay } from '@/components/ui/CrateDiggingOverlay';
import { DemoNote } from '@/components/ui/DemoNote';
import { DEMO_OWNER } from '@/lib/demo';
import { SharePersonaButton } from '@/components/ui/SharePersonaButton';
import Image from 'next/image';
import { PERSONA_RECORDS } from '@/lib/persona';
import { pressable } from '@/lib/pressable';
import { trackPersonaGenerated, trackPersonaRefreshed } from '@/lib/analytics';

interface MicroScene {
  id: number;
  title: string;
  description: string;
  tags: string[];
  color: 'primary' | 'secondary' | 'tertiary';
  signatureRecordId?: number;
  signatureRecord?: { artist: string; title: string } | null;
  signatureCover?: string | null;
}

interface PersonaData {
  title: string;
  description: string;
  microScenes: MicroScene[];
  signatureRecordId?: number;
  signatureRecord?: { artist: string; title: string };
  signatureCover?: string | null;
  images: { male: string | null; female: string | null };
  imagesReady: boolean;
  lastGenerated: string;
  cached?: boolean;
}

const PORTRAIT_ATTEMPTS = 12;
const PORTRAIT_RETRY_MS = 5000;

export default function PersonaClient() {
  const { releases, isSyncing, isAuthReady, user, startSync } = useDiscogsSync();
  const [persona, setPersona] = useState<PersonaData | null>(null);
  const [isLoadingText, setIsLoadingText] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isLoadingImages, setIsLoadingImages] = useState(false);
  const [overlayRelease, setOverlayRelease] = useState<DiscogsRelease | null>(null);
  const [hasAgreed, setHasAgreed] = useState(false); // to send records to Gemini, for this visit to the page

  const openRelease = (id?: number) => {
    if (!id) return;
    const match = releases.find(r => r.id === id);
    if (match) setOverlayRelease(match);
  };

  useEffect(() => {
    if (isAuthReady) {
      startSync();
    }
  }, [isAuthReady, startSync]);

  const generatePersona = async () => {
    setIsLoadingText(true);
    setHasFailed(false);
    try {
      // The server knows who is asking, and gets the records from Discogs itself
      const res = await fetch('/api/persona', { method: 'POST' });

      if (!res.ok) throw new Error(`Persona request failed: ${res.status}`);

      const data: PersonaData = await res.json();
      setPersona(data);
      setIsLoadingText(false);

      if (!data.cached) {
        trackPersonaGenerated();
      }

      if (data.cached && data.imagesReady) return;
      generateImages();

    } catch (error) {
      console.error('Persona generation error:', error);
      setHasFailed(true);
      setIsLoadingText(false);
    }
  };

  const generateImages = async () => {
    setIsLoadingImages(true);
    try {
      let res = await fetch('/api/persona/images', { method: 'POST' });
      // 409: they are being made for somebody else, who asked for the same persona just before
      for (let attempt = 1; res.status === 409 && attempt < PORTRAIT_ATTEMPTS; attempt++) {
        await new Promise(resolve => setTimeout(resolve, PORTRAIT_RETRY_MS));
        res = await fetch('/api/persona/images', { method: 'POST' });
      }

      if (res.ok) {
        const { images } = await res.json();
        setPersona(prev => prev ? { ...prev, images, imagesReady: true } : prev);
      }
    } catch (error) {
      console.error('Image generation error:', error);
    } finally {
      setIsLoadingImages(false);
    }
  };

  const isCollectionReady = isAuthReady && !isSyncing && releases.length > 0;
  const isStubMode = isLoadingText || !persona;
  const generationDate = persona ? new Date(persona.lastGenerated) : null;
  const timeSinceGen = generationDate
    ? Math.round((Date.now() - generationDate.getTime()) / (1000 * 60))
    : 0;

  return (
    <>
      <TopAppBar />
      <BottomNavBar />
      {overlayRelease && (
        <CrateDiggingOverlay
          subtitle={`${overlayRelease.basic_information.artists[0]?.name} — ${overlayRelease.basic_information.title}`}
          releases={[overlayRelease]}
          onClose={() => setOverlayRelease(null)}
        />
      )}
      <main className="pt-28 pb-32 px-6 max-w-5xl mx-auto space-y-16">
        <DemoNote text={`This will be a portrait of ${DEMO_OWNER}'s collection.`} action="Get your own" />

        {/* Nothing goes to Gemini before this is answered */}
        {!hasAgreed && (
          <section className="grid md:grid-cols-12 md:items-end gap-10 md:gap-0 animate-in fade-in duration-500">
            <div className="md:col-span-7 space-y-6">
              <span className="font-label font-bold text-[10px] tracking-widest uppercase text-primary">Sonic Persona</span>
              <h2 className="font-headline font-black text-5xl md:text-7xl uppercase tracking-tighter leading-none">{user ? 'Who do your records say you are?' : `What do ${DEMO_OWNER}'s records say?`}</h2>
              <p className="font-body italic text-xl text-on-surface-variant leading-tight max-w-md">
                An AI music critic reads {user ? 'your' : 'this demo'} collection, names its archetype and paints its portrait.
              </p>
            </div>
            <div className="md:col-span-6 md:col-start-7 md:-ml-8 md:mt-16 p-8 rounded-xl bg-surface-container-high shadow-[0_20px_40px_rgba(0,0,0,0.4)] space-y-6">
              <h3 className="font-label font-bold uppercase text-xs tracking-[0.3em] text-tertiary">Before we start</h3>
              <div className="font-body text-base text-on-surface/80 leading-relaxed space-y-3">
                <p>
                  This sends the artists, titles, genres and styles of {releases.length > PERSONA_RECORDS ? `the ${PERSONA_RECORDS} newest records` : 'the records'} to <strong className="text-on-surface">Google Gemini</strong>.
                  {user && ' Your Discogs username is not sent to Google.'}
                </p>
                {user && <p>We keep the profile for 7 days. The portraits get a random public web address, without your username.</p>}
              </div>
              <button
                onClick={() => { setHasAgreed(true); generatePersona(); }}
                disabled={!isCollectionReady}
                className="w-full bg-linear-45 from-primary to-primary-container text-on-primary-fixed px-8 py-4 font-label font-black uppercase text-xs tracking-widest rounded-xs hover:brightness-110 transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {!isCollectionReady ? 'Loading the collection...' : user ? 'Create my persona' : `Create ${DEMO_OWNER}'s persona`}
              </button>
            </div>
          </section>
        )}

        {/* Loading skeleton — nav stays visible, only content area spins */}
        {hasFailed && (
          <div className="py-40 text-center space-y-4">
            <h2 className="font-headline font-black text-2xl uppercase tracking-tighter">No signal</h2>
            <p className="font-body italic text-lg text-on-surface-variant">Your persona could not be generated right now. Please try again later.</p>
          </div>
        )}
        {hasAgreed && isStubMode && !hasFailed && (
          <div className="flex flex-col items-center justify-center py-40 space-y-6 text-center animate-in fade-in duration-500">
            <div className="w-12 h-12 border-2 border-primary/20 border-t-primary rounded-full animate-spin-slow" />
            <div className="space-y-2 animate-pulse">
              <p className="font-headline font-black text-2xl uppercase tracking-tighter">Capturing the Pulse...</p>
              <p className="font-label text-xs uppercase tracking-[0.2em] text-on-surface-variant">Synthesizing your musical identity</p>
            </div>
          </div>
        )}

        {/* Full content — rendered once text is ready */}
        {!isStubMode && (
          <div className="space-y-16 animate-in fade-in duration-1000">

            {/* Hero */}
            <section className="space-y-6">
              <div className="flex justify-between items-start">
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <span className="h-[2px] w-12 bg-primary" />
                    <span className="font-label font-bold text-xs tracking-widest uppercase text-secondary">ARCHIVE NO. 842-EP</span>
                  </div>
                  <h2 className="font-headline font-black text-3xl sm:text-5xl md:text-7xl uppercase tracking-tighter leading-none max-w-3xl wrap-break-word">
                    {persona!.title}
                  </h2>
                </div>
                {persona!.cached && (
                  <div className="hidden md:flex flex-col items-end text-right">
                    <div className="px-3 py-1 bg-surface-container-high rounded-xs">
                      <span className="font-label font-bold text-[10px] uppercase tracking-widest text-on-surface-variant/60">Profile Cached</span>
                    </div>
                    <p className="text-[10px] font-body italic text-on-surface-variant/40 mt-1">Generated {timeSinceGen}m ago</p>
                  </div>
                )}
              </div>
            </section>

            {/* Signature Record */}
            {(persona!.signatureCover || persona!.signatureRecord) && (
              <div
                className={`flex items-center gap-6 ${persona!.signatureRecordId ? 'cursor-pointer group/sig' : ''}`}
                {...(persona!.signatureRecordId && pressable(() => openRelease(persona!.signatureRecordId)))}
              >
                <div className="relative shrink-0 w-20 h-20 rounded-xs overflow-hidden shadow-xl shadow-black/40 transition-transform duration-300 group-hover/sig:scale-105">
                  {persona!.signatureCover ? (
                    <Image
                      src={persona!.signatureCover}
                      alt={persona!.signatureRecord?.title ?? 'Signature record'}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-surface-container-low flex items-center justify-center">
                      <span className="material-symbols-outlined text-on-surface/20 text-3xl">album</span>
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="font-label font-bold text-[10px] uppercase tracking-[0.3em] text-on-surface-variant/50">Signature Record</p>
                  <p className="font-headline font-bold text-lg leading-tight tracking-tight group-hover/sig:text-primary transition-colors duration-200">{persona!.signatureRecord?.title}</p>
                  <p className="font-body text-sm text-on-surface-variant/70">{persona!.signatureRecord?.artist}</p>
                </div>
              </div>
            )}

            {/* Avatars */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(['male', 'female'] as const).map(gender => (
                <div
                  key={gender}
                  className={`relative group aspect-4/5 bg-surface-container-low overflow-hidden rounded-lg shadow-2xl transition-all duration-500 hover:shadow-${gender === 'male' ? 'primary' : 'secondary'}/5`}
                >
                  {persona!.images[gender] ? (
                    <Image
                      src={persona!.images[gender]!}
                      alt={gender === 'male' ? 'Masculine Identity' : 'Feminine Identity'}
                      fill
                      className="object-cover mix-blend-luminosity hover:mix-blend-normal transition-all duration-1000 animate-in zoom-in-105 scale-105 group-hover:scale-100"
                    />
                  ) : (
                    <div className="w-full h-full bg-surface-container-lowest/50 animate-pulse flex items-center justify-center">
                      {isLoadingImages
                        ? <span className="font-label text-[10px] uppercase tracking-widest text-on-surface/20">Generating...</span>
                        : <span className="material-symbols-outlined text-on-surface/5 text-6xl">person</span>
                      }
                    </div>
                  )}
                </div>
              ))}
            </section>

            {/* AI Narrative */}
            <section className="bg-surface-container-high p-8 md:p-16 relative overflow-hidden rounded-xs group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-all duration-700">
                <span className="material-symbols-outlined text-9xl scale-125" style={{ fontVariationSettings: "'FILL' 1" }}>graphic_eq</span>
              </div>
              <div className="relative z-10 space-y-8 max-w-3xl">
                <h3 className="font-headline font-bold text-xs uppercase tracking-[0.4em] text-tertiary">THE COLLECTOR&apos;S ARCHETYPE</h3>
                <p className="font-body text-2xl md:text-4xl italic leading-relaxed md:leading-10 text-on-surface tracking-tight">
                  &quot;{persona!.description}&quot;
                </p>
                <div className="flex flex-wrap gap-4 pt-4">
                  <SharePersonaButton
                    title={persona!.title}
                    description={persona!.description}
                    portrait={persona!.images.male ?? persona!.images.female}
                  />
                  {user && (
                    <button
                      onClick={() => {
                        if (!persona!.cached || Date.now() - generationDate!.getTime() > 60 * 60 * 1000) {
                          trackPersonaRefreshed();
                          setPersona(null);
                          generatePersona();
                        }
                      }}
                      disabled={!!persona!.cached && timeSinceGen < 60}
                      className="bg-surface-container-highest text-on-surface px-8 py-4 font-label font-bold uppercase text-[10px] tracking-[0.2em] rounded-xs hover:bg-surface-bright transition-all disabled:opacity-30 disabled:cursor-not-allowed group relative"
                    >
                      <span className="group-disabled:opacity-40">REFRESH ANALYSIS</span>
                      {persona!.cached && timeSinceGen < 60 && (
                        <span className="absolute -top-10 left-1/2 -translate-x-1/2 w-32 bg-surface-container-highest p-2 text-[8px] opacity-0 group-hover:opacity-100 transition-opacity rounded-xs pointer-events-none">
                          Cooldown active. {60 - timeSinceGen}m remaining.
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Micro-Scenes */}
            <section className="space-y-12">
              <div className="space-y-4">
                <h3 className="font-headline font-black text-4xl uppercase tracking-tighter">Persona Sub-Strata</h3>
                <div className="h-1 w-24 bg-surface-container-highest" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-1 rounded-xs overflow-hidden">
                {persona!.microScenes.map((scene, idx) => (
                  <div
                    key={scene.id}
                    className="relative bg-surface-container-low/50 p-10 space-y-8 group hover:bg-surface-container-high transition-all duration-500 overflow-hidden"
                  >
                    {/* Cover as a very faint full-bleed background texture */}
                    {scene.signatureCover && (
                      <div className="absolute inset-0 opacity-[0.06] group-hover:opacity-[0.11] transition-opacity duration-700 pointer-events-none">
                        <Image src={scene.signatureCover} alt="" fill className="object-cover grayscale" aria-hidden />
                      </div>
                    )}

                    <div className="relative flex justify-between items-start">
                      <span className={`font-headline font-black text-7xl text-on-surface/5 transition-all duration-700 ${
                        scene.color === 'primary' ? 'group-hover:text-primary/10' :
                        scene.color === 'secondary' ? 'group-hover:text-secondary/10' : 'group-hover:text-tertiary/10'
                      }`}>
                        0{idx + 1}
                      </span>
                      <div className={`w-8 h-[2px] mt-8 ${
                        scene.color === 'primary' ? 'bg-primary' :
                        scene.color === 'secondary' ? 'bg-secondary' : 'bg-tertiary'
                      }`} />
                    </div>
                    <div className="relative space-y-4">
                      <h4 className="font-headline font-bold text-2xl leading-tight tracking-tighter">{scene.title}</h4>
                      <p className="font-body text-on-surface-variant/80 text-base leading-relaxed h-24 overflow-hidden">
                        {scene.description}
                      </p>
                    </div>
                    <div className="relative pt-4 flex items-end justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        {scene.tags.map(tag => (
                          <span
                            key={tag}
                            className="px-3 py-1.5 bg-surface-container-highest/50 text-[9px] font-label font-bold uppercase tracking-widest text-on-surface-variant/60"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      {scene.signatureCover && (
                        <button
                          onClick={() => openRelease(scene.signatureRecordId)}
                          className="shrink-0 relative w-10 h-10 rounded-xs overflow-hidden opacity-50 hover:opacity-100 transition-all duration-300 hover:scale-110"
                          title={scene.signatureRecord ? `${scene.signatureRecord.artist} — ${scene.signatureRecord.title}` : undefined}
                        >
                          <Image src={scene.signatureCover} alt={scene.signatureRecord?.title ?? ''} fill className="object-cover" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

          </div>
        )}

        <div className="h-16" />
      </main>
    </>
  );
}
