"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

/**
 * A window on top of the page. The browser's own <dialog> keeps the focus inside, closes on Escape
 * and returns the focus to whatever opened it. Render it only while it is open.
 */
export function Dialog({ label, onClose, onKeyDown, className = '', children }: {
  label: string;
  onClose: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden'; // the page behind it must not scroll
    dialog.showModal();
    return () => {
      document.body.style.overflow = overflow;
      dialog.close(); // while still in the page, or the focus is not returned
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault(); // closing is up to the parent, which stops rendering this
        onClose();
      }}
      onKeyDown={(event) => {
        event.stopPropagation(); // keys pressed here are not meant for the page behind it
        onKeyDown?.(event);
      }}
      className={`fixed inset-0 m-0 p-0 w-full h-full max-w-none max-h-none bg-transparent text-on-surface backdrop:bg-transparent ${className}`}
    >
      {children}
    </dialog>
  );
}
