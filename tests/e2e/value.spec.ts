import { test, expect } from '@playwright/test';
import type { PriceSuggestion, ReleaseDetails } from '../../src/lib/discogs';
import { getCollectionTotal, getValue, needsPriceCheck } from '../../src/lib/value';

// What a record counts for in the vault. No browser needed.

const forSale = (lowest_price: number | null, currency: string | null = 'EUR'): ReleaseDetails => ({
  id: 1, lowest_price, currency, country: 'UK', fetchedAt: 1, community: { have: 1, want: 1, rating: { count: 1, average: 4 } },
});
const suggested = (veryGood: number | null, veryGoodPlus: number | null, currency: string | null = 'EUR'): PriceSuggestion => ({
  id: 1, currency, veryGood, veryGoodPlus, fetchedAt: 1,
});

test('a normal price is taken as it is, without a second lookup', () => {
  for (const price of [1.5, 30]) {
    expect(needsPriceCheck(forSale(price))).toBe(false);
    expect(getValue(forSale(price))).toEqual({ amount: price, currency: 'EUR', basis: 'cheapest' });
  }
});

test('a high price counts only after it was checked', () => {
  expect(needsPriceCheck(forSale(30.01))).toBe(true);
  expect(getValue(forSale(186))).toBeNull();
  expect(getValue(forSale(186), suggested(28, 41))).toEqual({ amount: 41, currency: 'EUR', basis: 'capped' });
  expect(getValue(forSale(40), suggested(28, 41))).toEqual({ amount: 40, currency: 'EUR', basis: 'cheapest' });
  // Discogs has no suggestion: there is nothing better than the price itself
  expect(getValue(forSale(186), suggested(null, null, null))).toEqual({ amount: 186, currency: 'EUR', basis: 'cheapest' });
});

test('without a copy for sale the suggestion counts', () => {
  expect(needsPriceCheck(forSale(null))).toBe(true);
  expect(getValue(forSale(null), suggested(28, 41))).toEqual({ amount: 28, currency: 'EUR', basis: 'suggested' });
  expect(getValue(forSale(null), suggested(null, null, null))).toBeNull();
});

test('prices in another currency are never compared with the suggestions', () => {
  expect(needsPriceCheck(forSale(186, 'GBP'))).toBe(false);
  expect(getValue(forSale(186, 'GBP'), suggested(28, 41))).toEqual({ amount: 186, currency: 'GBP', basis: 'cheapest' });
  expect(needsPriceCheck(forSale(null, 'GBP'))).toBe(false);
  expect(getValue(forSale(null, 'GBP'), suggested(28, 41))).toBeNull();
});

test('the total counts every copy, and never adds up two currencies', () => {
  const details = { 1: forSale(10), 2: forSale(186), 3: forSale(99, 'GBP') };
  const prices = { 2: suggested(28, 41) };
  expect(getCollectionTotal([{ id: 1 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], details, prices)).toEqual({ amount: 61, currency: 'EUR', count: 3 });
  expect(getCollectionTotal([], {}, {})).toEqual({ amount: 0, currency: null, count: 0 });
});
