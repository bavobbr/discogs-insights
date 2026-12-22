"use client";

import { useState } from 'react';

const LABELS = { idle: 'Share identity', busy: 'Preparing...', saved: 'Image saved', failed: 'Try again' };

/** Shares the persona as an image: through the device's share menu, or as a download where there is none. */
export function SharePersonaButton({ title, description, portrait }: { title: string; description: string; portrait?: string | null }) {
  const [state, setState] = useState<keyof typeof LABELS>('idle');

  const share = async () => {
    setState('busy');
    try {
      const params = new URLSearchParams({ type: 'persona', title, description, ...(portrait && { image: portrait }) });
      const res = await fetch(`/api/og?${params}`);
      if (!res.ok) throw new Error(`Share image failed: ${res.status}`);
      const file = new File([await res.blob()], 'vinyl-pulse-persona.png', { type: 'image/png' });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: `My record collection says I am: ${title}. Find yours at vinyl-pulse.app` });
          return setState('idle');
        } catch (error) {
          // Closed the menu: done. Anything else, such as a browser that found the image took too long: download it.
          if (error instanceof DOMException && error.name === 'AbortError') return setState('idle');
        }
      }
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState('saved');
    } catch (error) {
      console.error('Sharing failed:', error);
      setState('failed');
    }
  };

  return (
    <button
      onClick={share}
      disabled={state === 'busy'}
      className="bg-primary-container text-on-primary-container px-8 py-4 font-label font-bold uppercase text-[10px] tracking-[0.2em] rounded-xs hover:opacity-90 transition-all active:scale-95 disabled:opacity-60 shadow-xl shadow-primary/10"
    >
      {LABELS[state]}
    </button>
  );
}
