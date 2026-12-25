import { test, expect } from '@playwright/test';
import { getVisitorKey, isWithinLimit } from '../../src/lib/limits';

// persona.spec.ts tests the limits with the shared store. These are the parts that need no server.

const keyOf = (address: string) => getVisitorKey(new Headers({ 'X-Real-IP': address }));

test('one IPv6 network counts as one visitor, however the address is written', () => {
  const home = keyOf('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
  expect(keyOf('2001:0db8:0001:0002::1')).toBe(home);
  expect(keyOf('2001:db8:1:3::1')).not.toBe(home);
  expect(keyOf('198.51.100.1')).not.toBe(keyOf('198.51.100.2'));
  expect(home).not.toContain('2001');
});

test('without the shared store, limits are kept in memory until their time is over', async () => {
  const use = () => isWithinLimit('in-memory-test', 2, 0.3);
  expect([await use(), await use(), await use()]).toEqual([true, true, false]);
  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(await use()).toBe(true);
});
