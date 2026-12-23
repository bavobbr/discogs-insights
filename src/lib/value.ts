import type { DiscogsRelease, PriceSuggestion, ReleaseDetails } from './discogs';

/**
 * What a record counts for in the vault: the cheapest copy for sale.
 *
 * That costs one Discogs request per record, but some sellers just try their luck. So a price above
 * this limit is checked against Discogs' price suggestions, which takes a second request.
 * Below it, even a silly price hardly changes the total or the ranking.
 *
 * The suggestions are in the currency of the site's own account, and Discogs does not convert.
 * Prices in any other currency are therefore not checked.
 */
export const CHECK_ABOVE = { amount: 30, currency: 'EUR' };

export interface RecordValue {
  amount: number;
  currency: string | null;
  /**
   * cheapest: the cheapest copy for sale;
   * capped: that copy costs more than the suggestion for Very Good Plus, so it counts for the suggestion;
   * suggested: nobody is selling, so this is the suggestion for Very Good.
   */
  basis: 'cheapest' | 'capped' | 'suggested';
}

/** Whether the value depends on Discogs' suggestion too. */
export function needsPriceCheck({ lowest_price, currency }: ReleaseDetails): boolean {
  return currency === CHECK_ABOVE.currency && (!lowest_price || lowest_price > CHECK_ABOVE.amount);
}

/** Null when it is not known (yet). A price that still has to be checked is not known. */
export function getValue(details?: ReleaseDetails, price?: PriceSuggestion): RecordValue | null {
  if (!details) return null;
  const { lowest_price: cheapest, currency } = details;
  if (needsPriceCheck(details)) {
    if (!price) return null;
    const suggestion = price.currency === currency ? price : null;
    if (!cheapest) {
      return suggestion?.veryGood ? { amount: suggestion.veryGood, currency, basis: 'suggested' } : null;
    }
    if (suggestion?.veryGoodPlus && suggestion.veryGoodPlus < cheapest) {
      return { amount: suggestion.veryGoodPlus, currency, basis: 'capped' };
    }
  }
  return cheapest ? { amount: cheapest, currency, basis: 'cheapest' } : null;
}

/** All copies together. count: how many have a known value. */
export function getCollectionTotal(
  releases: Pick<DiscogsRelease, 'id'>[],
  details: Record<number, ReleaseDetails>,
  prices: Record<number, PriceSuggestion>,
): { amount: number; currency: string | null; count: number } {
  const values = releases.flatMap(({ id }) => getValue(details[id], prices[id]) ?? []);
  const currency = values[0]?.currency ?? null;
  const same = values.filter(value => value.currency === currency); // the account changed currency: never add those up
  return { amount: same.reduce((sum, value) => sum + value.amount, 0), currency, count: same.length };
}
