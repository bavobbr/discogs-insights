"use client";

import { useId, useState, type FormEvent } from 'react';
import { enqueueDiscogsRequest } from '@/lib/clientRateLimiter';
import { LoginLink } from './LoginLink';

const TEXT_LINK = 'text-primary hover:text-primary-fixed underline underline-offset-4 transition-colors';

/** Why a username did not work: the error the server answers with. */
const PROBLEMS: Record<string, React.ReactNode> = {
  private: (
    <>
      This collection is private. Make it public in your{' '}
      <a href="https://www.discogs.com/settings/privacy" target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>Discogs privacy settings</a>
      {' '}and try again, or log in below.
    </>
  ),
  unknown: 'There is no Discogs user with this name. Check the spelling?',
  empty: 'This collection has no records yet.',
  failed: 'Discogs did not answer. Please try again in a moment.',
};

/**
 * The two ways to see your own records. A username comes first: it needs no access to the account.
 * Logging in is for private collections.
 */
export function ConnectForm() {
  const id = useId();
  const [username, setUsername] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isChecking || !username.trim()) return;
    setIsChecking(true);
    setProblem(null);
    try {
      const res = await enqueueDiscogsRequest(() => fetch('/api/auth/username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      }));
      // Load this page again, now with their records
      if (res.ok) return window.location.assign(window.location.pathname);
      const { error } = await res.json();
      setProblem(error in PROBLEMS ? error : 'failed');
    } catch {
      setProblem('failed');
    }
    setIsChecking(false);
  };

  return (
    <div className="max-w-xl">
      <form onSubmit={submit}>
        <label htmlFor={id} className="block mb-2 font-label font-bold uppercase text-[10px] tracking-widest text-on-surface/60">Your Discogs username</label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id={id}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={64}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={problem ? `${id}-problem` : `${id}-hint`}
            aria-invalid={!!problem}
            className="flex-1 min-w-0 px-4 py-3.5 rounded-xs bg-surface-container-highest font-body text-lg text-on-surface"
          />
          <button
            type="submit"
            disabled={isChecking}
            className="px-8 py-4 rounded-xs bg-linear-45 from-primary to-primary-container text-on-primary-fixed font-label font-black uppercase text-xs tracking-widest whitespace-nowrap hover:brightness-110 active:scale-[0.98] transition disabled:opacity-60"
          >
            {isChecking ? 'Digging...' : 'Show my crates'}
          </button>
        </div>
        {problem
          ? <p id={`${id}-problem`} role="alert" className="mt-3 font-body text-base text-primary-fixed leading-relaxed">{PROBLEMS[problem]}</p>
          : <p id={`${id}-hint`} className="mt-3 font-body text-base text-on-surface-variant leading-relaxed">No login, no access to your account. Works if your collection is public.</p>}
      </form>

      <p className="mt-6 font-body text-sm text-on-surface/60 leading-relaxed">
        Private collection? <LoginLink className={TEXT_LINK}>Log in with Discogs</LoginLink> instead. Discogs has no read-only login, so
        this technically gives Vinyl Pulse full access to your account. It is only used to read, and you can revoke it at any time.
      </p>
    </div>
  );
}
