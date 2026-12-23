"use client";

import { useState } from 'react';
import { ConnectForm } from './ConnectForm';
import { Dialog } from './Dialog';

/** Opens a window that asks for a Discogs username, or a login. */
export function ConnectButton({ className, children }: { className: string; children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <button onClick={() => setIsOpen(true)} className={className}>{children}</button>
      {isOpen && (
        <Dialog label="See your own records" onClose={close} className="flex items-end sm:items-center justify-center text-left">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={close} />
          <div className="relative w-full sm:max-w-lg p-6 sm:p-8 rounded-t-xl sm:rounded-xl bg-surface-container-high shadow-[0_20px_40px_rgba(0,0,0,0.4)]">
            <h2 className="mb-6 pr-12 font-headline font-black text-3xl uppercase tracking-tighter leading-none">See your own records</h2>
            <ConnectForm />
            {/* Last, so the window opens with the focus on the username */}
            <button onClick={close} aria-label="Close" className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-xs text-on-surface/60 hover:text-on-surface hover:bg-surface-bright transition-colors">
              <span className="material-symbols-outlined text-base">close</span>
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
