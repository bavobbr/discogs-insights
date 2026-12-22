import { type DiscogsAuth, fetchAccountCurrency, getUserKey } from './discogs';
import { readAccountCurrency, writeAccountCurrency } from './discogsCache';
import { MAX_AGE, isFresh } from './cachePolicy';

const known = new Map<string, { currency: string; fetchedAt: number }>();

/**
 * The currency Discogs uses for prices in answers to this user (for guests: to the site's own account).
 * A release's lowest price comes as a bare number, in the currency set in the account's settings.
 * Null when it could not be found out; prices are then shown without a currency and not shared.
 */
export async function getAccountCurrency(auth?: DiscogsAuth): Promise<string | null> {
  const user = getUserKey(auth);
  const remembered = known.get(user);
  if (remembered && isFresh(remembered.fetchedAt, MAX_AGE.accountCurrency)) return remembered.currency;

  let currency = await readAccountCurrency(user);
  if (!currency) {
    currency = await fetchAccountCurrency(auth);
    if (currency) await writeAccountCurrency(user, currency);
  }
  if (currency) known.set(user, { currency, fetchedAt: Date.now() });
  return currency;
}
