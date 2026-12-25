/** Stand-in for Google Gemini: every persona gets a new number, so a test can tell them apart. */
import { RECORDS } from './collection.mjs';

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** What was sent to Gemini. @type {{ kind: 'text' | 'image', prompt: string }[]} */
export const prompts = [];

/** @param {string} path @param {any} body */
export function handleGemini(path, body) {
  const kind = path.includes('image') ? 'image' : 'text';
  const prompt = body.contents[0].parts[0].text;
  prompts.push({ kind, prompt });
  const persona = {
    title: `Persona ${prompts.length}`, description: 'Mocked.', signatureRecordId: RECORDS[0].id,
    microScenes: [{ id: 1, title: 'Scene', description: 'Mocked.', tags: ['A'], color: 'primary', signatureRecordId: RECORDS[1].id }],
    malePrompt: `He listens to persona ${prompts.length}`, femalePrompt: `She listens to persona ${prompts.length}`,
  };
  const part = kind === 'image' ? { inlineData: { mimeType: 'image/png', data: PIXEL } } : { text: JSON.stringify(persona) };
  return { candidates: [{ index: 0, content: { role: 'model', parts: [part] }, finishReason: 'STOP' }] };
}
