import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { test, expect, loginCookie } from './fixtures';
import { RECORDS } from './collection.mjs';

// Personas cost money at Google, and say what someone owns. So: only your own, and not without end.
// Runs on an app server with a fake Gemini that allows 5 personas an hour per address, and 16 a day.

const APP = 'http://127.0.0.1:3103';
const promptsSent = async (): Promise<{ kind: string; prompt: string }[]> => (await fetch('http://127.0.0.1:4010/gemini/prompts')).json();
const FORGED = 'title=Forged&description=Forged&username=persona-owner&image=https%3A%2F%2Fexample.com%2Fforged.png';
const publicCookie = (username: string) => `discogs_public_username=${username}`;

let visitors = 0;
const contexts: APIRequestContext[] = [];
const portraits: string[] = [];

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  await Promise.all(contexts.map((context) => context.dispose()));
  // Without Blob storage the portraits are files in the project
  await Promise.all(portraits.map((url) => unlink(path.join('public', url)).catch(() => {})));
});

test('a persona is about the records Discogs has for you, whatever the request says', async ({ playwright }) => {
  const me = await visit(playwright, loginCookie('persona-reader'));
  const before = (await promptsSent()).length;
  const response = await me.post('/api/persona', { data: { username: 'someone-else', releases: [invented] } });
  expect(response.status()).toBe(200);
  expect((await response.json()).signatureRecord).toEqual({ artist: 'The Paper Suns', title: 'Glass Harbour' });

  const [{ prompt }, ...more] = (await promptsSent()).slice(before);
  expect(more).toEqual([]);
  for (const { title } of RECORDS) expect(prompt).toContain(title);
  expect(prompt).not.toContain('Invented Record');
  expect(prompt).not.toContain('persona-reader');
});

test('nobody else can read or replace the persona of a login', async ({ playwright }) => {
  const owner = await visit(playwright, loginCookie('persona-owner'));
  const mine = await (await owner.post('/api/persona')).json();

  const claim = { data: { username: 'persona-owner', releases: [invented] } };
  const guest = await (await (await visit(playwright)).post('/api/persona', claim)).json();
  expect(guest.title).not.toBe(mine.title);
  // The collection of this name may be public, but typing a name proves nothing
  const byName = await (await (await visit(playwright, publicCookie('persona-owner'))).post('/api/persona', claim)).json();
  expect(byName.title).not.toBe(mine.title);

  expect(await (await owner.post('/api/persona')).json()).toMatchObject({ title: mine.title, cached: true });
});

test('portraits are made once', async ({ playwright }) => {
  const me = await visit(playwright, loginCookie('persona-portraits'));
  await me.post('/api/persona');
  const before = (await promptsSent()).length;

  const together = await Promise.all([me.post('/api/persona/images'), me.post('/api/persona/images')]);
  expect(together.map((r) => r.status()).sort()).toEqual([200, 409]);
  const { images } = await together.find((r) => r.ok())!.json();
  portraits.push(images.male, images.female);
  expect(images.male).toMatch(/_male\.png$/);

  expect(await (await me.post('/api/persona/images')).json()).toEqual({ images });
  expect((await promptsSent()).slice(before).map((p) => p.kind)).toEqual(['image', 'image']);
});

test('no portraits of someone else, by naming them', async ({ playwright }) => {
  const stranger = await visit(playwright, loginCookie('persona-stranger'));
  const before = (await promptsSent()).length;
  expect((await stranger.post('/api/persona/images', { data: { username: 'persona-owner' } })).status()).toBe(400);
  expect(await promptsSent()).toHaveLength(before);
});

test('the share image shows your own persona, and nothing from the address', async ({ playwright }) => {
  const [owner, stranger, guest] = [await visit(playwright, loginCookie('persona-owner')), await visit(playwright, loginCookie('persona-stranger')), await visit(playwright)];
  const mine = await owner.get('/api/persona/card');
  expect(mine.headers()['content-type']).toBe('image/png');
  // The same address is another image for someone else, so nobody in between may keep it
  expect(mine.headers()['cache-control']).toContain('no-store');
  expect((await stranger.get('/api/persona/card')).status()).toBe(404);

  const demo = await (await guest.get('/api/persona/card')).body();
  expect(demo.equals(await mine.body())).toBe(false);
  expect((await (await guest.get(`/api/persona/card?${FORGED}`)).body()).equals(demo)).toBe(true);
  // What link previews show is always the demo, whoever asks
  expect((await (await owner.get(`/api/og?type=persona&${FORGED}`)).body()).equals(demo)).toBe(true);
});

test('a long text is cut off on the share image, instead of filling it', async ({ playwright }) => {
  const visitor = await visit(playwright, loginCookie('persona-writer'));
  const cardWith = async (description: string) => {
    const persona = { title: 'The Writer', description, microScenes: [], images: { male: null, female: null }, imagesReady: true, lastGenerated: new Date().toISOString() };
    await fetch('http://127.0.0.1:4010/kv', { method: 'POST', body: JSON.stringify(['SET', 'persona:v2-login-persona-writer', JSON.stringify(persona)]) });
    return (await visitor.get('/api/persona/card')).body();
  };
  const start = 'An incisive review of the profile. '.repeat(8);
  const card = await cardWith(start + 'One ending. '.repeat(20));
  expect((await cardWith(start + 'Quite another ending. '.repeat(20))).equals(card)).toBe(true);
  expect((await cardWith('Another start. ' + start)).equals(card)).toBe(false);
});

test('a private collection stays private', async ({ playwright }) => {
  const visitor = await visit(playwright, publicCookie('private-crates'));
  const before = (await promptsSent()).length;
  expect((await visitor.post('/api/persona')).status()).toBe(403);
  expect(await promptsSent()).toHaveLength(before);
});

test('one address gets five new personas an hour', async ({ playwright }) => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `persona-crowd-${x}`);
  const crowd = await Promise.all(names.map((name) => visit(playwright, loginCookie(name), '203.0.113.99')));
  const before = (await promptsSent()).length;
  const answers = await Promise.all(crowd.map((visitor) => visitor.post('/api/persona')));
  expect(answers.map((r) => r.status()).sort()).toEqual([200, 200, 200, 200, 200, 429]);
  expect(await promptsSent()).toHaveLength(before + 5);

  // Seeing one that is there already costs nothing
  const served = crowd[answers.findIndex((r) => r.ok())];
  expect((await served.post('/api/persona')).status()).toBe(200);
  // The one who was refused can still get theirs from another address
  const refused = names[answers.findIndex((r) => !r.ok())];
  expect((await (await visit(playwright, loginCookie(refused))).post('/api/persona')).status()).toBe(200);
});

test('there is a limit for everyone together', async ({ playwright }) => {
  const before = (await promptsSent()).filter((p) => p.kind === 'text').length;
  expect(before).toBeLessThan(16);
  for (let made = before; made < 16; made++) {
    expect((await (await visit(playwright, loginCookie(`persona-day-${made}`))).post('/api/persona')).status()).toBe(200);
  }
  expect((await (await visit(playwright, loginCookie('persona-too-late'))).post('/api/persona')).status()).toBe(429);
  expect((await promptsSent()).filter((p) => p.kind === 'text')).toHaveLength(16);
});

/** Everyone comes from an address of their own, unless the test says otherwise. */
async function visit(playwright: { request: { newContext(options: object): Promise<APIRequestContext> } }, cookie = '', address = `198.51.100.${++visitors}`) {
  const context = await playwright.request.newContext({ baseURL: APP, extraHTTPHeaders: { 'X-Real-IP': address, ...(cookie && { Cookie: cookie }) } });
  contexts.push(context);
  return context;
}

const invented = {
  id: 1, instance_id: 1, date_added: '2024-01-01T10:00:00-08:00', rating: 0,
  basic_information: { id: 1, title: 'Invented Record', artists: [{ name: 'Nobody' }], genres: ['Rock'], styles: [], cover_image: '' },
};
