"use client";

import { useEffect, useRef } from 'react';
import { type CollectionFilter, NO_FILTER, isFiltering } from '@/lib/search';

const FIELD = 'h-12 rounded-xs bg-surface-container-lowest text-on-surface outline-1 -outline-offset-1 outline-outline-variant/15 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-secondary/60 transition-colors';

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${FIELD} min-w-0 flex-1 md:flex-none md:w-44 px-4 scheme-dark cursor-pointer font-label font-bold text-xs uppercase tracking-widest`}
    >
      <option value="">{label}: all</option>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}

export function CollectionSearch({ filter, onChange, genres, decades, resultCount }: {
  filter: CollectionFilter;
  onChange: (filter: CollectionFilter) => void;
  genres: string[];
  decades: string[];
  resultCount: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  // "/" jumps to the search field, except while typing or when a window is open
  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element).closest?.('input, select, textarea') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const results = resultCount === 0 ? 'No records found' : `${resultCount} ${resultCount === 1 ? 'record' : 'records'} found`;

  return (
    <div role="search" className="mb-11">
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <span aria-hidden="true" className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant/60 pointer-events-none">search</span>
          <input
            ref={inputRef}
            type="search"
            aria-keyshortcuts="/"
            aria-label="Search your collection"
            placeholder="Artist, title or label"
            value={filter.query}
            onChange={(e) => onChange({ ...filter, query: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Escape') onChange({ ...filter, query: '' }); }}
            className={`peer ${FIELD} w-full pl-13 pr-14 font-body text-lg placeholder:italic placeholder:text-on-surface-variant/50 [&::-webkit-search-cancel-button]:hidden`}
          />
          <kbd aria-hidden="true" className="hidden lg:peer-placeholder-shown:peer-not-focus:flex absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 items-center justify-center rounded-xs bg-surface-container-high font-label font-bold text-xs text-on-surface-variant/70 pointer-events-none">/</kbd>
        </div>
        <div className="flex gap-3">
          <Choice label="Genre" value={filter.genre} options={genres} onChange={(genre) => onChange({ ...filter, genre })} />
          <Choice label="Decade" value={filter.decade} options={decades} onChange={(decade) => onChange({ ...filter, decade })} />
        </div>
      </div>
      <div className="mt-4 min-h-6 flex items-center gap-6">
        <p aria-live="polite" className="font-body italic text-lg text-on-surface-variant">{isFiltering(filter) && results}</p>
        {isFiltering(filter) && (
          <button onClick={() => onChange(NO_FILTER)} className="font-label font-bold uppercase text-xs tracking-widest text-primary hover:text-primary-fixed transition-colors">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
