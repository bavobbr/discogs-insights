import { NextResponse } from 'next/server';
import type { Part } from '@google/generative-ai';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { getGeminiModel } from '@/lib/gemini';
import { claim } from '@/lib/limits';
import { getPersonaKey, readPersonaData, writePersonaData, writePersonaImage } from '@/lib/personaStorage';
import { readAuth } from '@/lib/session';

const MAX_DURATION_SECONDS = 5 * 60;

/** The portraits that go with the visitor's own persona. Made once for each persona. */
export async function POST() {
  const imageModel = getGeminiModel('gemini-3.1-flash-lite-image');
  if (!imageModel) {
    return NextResponse.json({ error: 'Gemini API key not configured' }, { status: 500 });
  }

  try {
    const key = getPersonaKey(await readAuth());

    const existingData = await readPersonaData(key);
    if (!existingData) {
      return NextResponse.json({ error: 'No persona found — generate text persona first' }, { status: 400 });
    }

    if (existingData.imagesReady) return NextResponse.json({ images: existingData.images });

    const { malePrompt, femalePrompt } = existingData;
    if (!malePrompt || !femalePrompt) {
      return NextResponse.json({ error: 'No prompts found — generate text persona first' }, { status: 400 });
    }

    // Named after this persona, so a new one does not have to wait for the claim on the old one
    if (!(await claim(`persona:images:${key}:${existingData.lastGenerated}`, MAX_DURATION_SECONDS))) {
      return NextResponse.json({ error: 'Already being made' }, { status: 409 });
    }

    const FALLBACK_PROMPTS: Record<string, string> = {
      male:   'Illustrated artistic portrait of a male music lover. Mood: confident, passionate, absorbed in music — never sad or brooding. Abstract, painterly style. No text.',
      female: 'Illustrated artistic portrait of a female music lover. Mood: confident, passionate, absorbed in music — never sad or brooding. Abstract, painterly style. No text.',
    };

    const generateImage = async (prompt: string, suffix: string): Promise<string | null> => {
      const attemptGenerate = async (p: string, attempt: number): Promise<{ data: string; mimeType: string } | null> => {
        console.log(`[Gemini:image:${suffix}] attempt ${attempt} → "${p.slice(0, 80)}..."`);
        const t0 = Date.now();
        const result = await imageModel.generateContent({
          contents: [{ role: 'user', parts: [{ text: p }] }],
          // responseModalities is an experimental field not yet in the SDK types
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] } as any,
        });
        console.log(`[Gemini:image:${suffix}] ← received in ${Date.now() - t0}ms`);

        const parts: Part[] = result.response.candidates?.[0]?.content?.parts ?? [];
        const imagePart = parts.find((p): p is Part & { inlineData: { data: string; mimeType: string } } =>
          'inlineData' in p && p.inlineData !== undefined
        );
        if (imagePart) {
          return imagePart.inlineData;
        }

        // Log the refusal text so we can diagnose prompt issues
        const textPart = parts.find((p): p is Part & { text: string } => 'text' in p && typeof p.text === 'string');
        const finishReason = result.response.candidates?.[0]?.finishReason;
        console.warn(`[Gemini:image:${suffix}] no image (attempt ${attempt}). finishReason=${finishReason} text="${textPart?.text?.slice(0, 200)}"`);
        return null;
      };

      try {
        // Attempt 1: use the AI-generated prompt
        let inlineData = await attemptGenerate(prompt, 1);

        // Attempt 2: fall back to a minimal safe prompt
        if (!inlineData) {
          console.warn(`[Gemini:image:${suffix}] retrying with fallback prompt`);
          inlineData = await attemptGenerate(FALLBACK_PROMPTS[suffix] ?? prompt, 2);
        }

        if (!inlineData) return null;

        const buffer = Buffer.from(inlineData.data, 'base64');
        const url = await writePersonaImage(suffix, buffer);
        console.log(`[Gemini:image:${suffix}] saved → ${url}`);
        return url;
      } catch (e) {
        console.error(`[Gemini:image:${suffix}] failed:`, e);
        return null;
      }
    };

    console.log(`[Gemini:image] → starting parallel generation for ${key}`);
    const imageT0 = Date.now();
    const [maleUrl, femaleUrl] = await Promise.all([
      generateImage(malePrompt as string, 'male'),
      generateImage(femalePrompt as string, 'female'),
    ]);
    console.log(`[Gemini:image] ← both done in ${Date.now() - imageT0}ms`);

    const updated = { ...existingData, images: { male: maleUrl, female: femaleUrl }, imagesReady: true };
    await writePersonaData(key, updated);

    return NextResponse.json({ images: { male: maleUrl, female: femaleUrl } });

  } catch (error) {
    return discogsErrorResponse(error, 'Persona images');
  }
}
