import { NextRequest, NextResponse } from 'next/server';
import { discogsErrorResponse } from '@/lib/apiResponses';
import { getGeminiModel } from '@/lib/gemini';
import { getVisitorKey, isWithinLimit } from '@/lib/limits';
import { getNewestRecords } from '@/lib/newestRecords';
import { PERSONA_RECORDS } from '@/lib/persona';
import { getPersonaKey, readPersonaData, writePersonaData } from '@/lib/personaStorage';
import { readAuth } from '@/lib/session';

// Cooldown period: 1 hour in milliseconds
const COOLDOWN_MS = 60 * 60 * 1000;

// New personas only: one that is still there costs nothing. The portraits come with these, once each.
const HOUR_SECONDS = 60 * 60;
const HOURLY_PER_VISITOR = 5;
const DAILY_FOR_EVERYONE = Number(process.env.PERSONA_DAILY_LIMIT) || 100;

// The page shows them in one row. Gemini is asked for this many; any extra are dropped.
const SCENE_COUNT = 3;

interface MicroScene {
  signatureRecordId?: number;
  [key: string]: unknown;
}

interface GeminiTextResponse {
  microScenes?: MicroScene[];
  signatureRecordId?: number;
  [key: string]: unknown;
}

const tooMany = () => NextResponse.json({ error: 'Too many new personas, try again later' }, { status: 429 });

/** The persona of whoever asks. Takes nothing from the request itself: that could name anyone, and any records. */
export async function POST(request: NextRequest) {
  const textModel = getGeminiModel('gemini-3.5-flash-lite');
  if (!textModel) {
    return NextResponse.json({ error: 'Gemini API key not configured' }, { status: 500 });
  }

  try {
    const auth = await readAuth();
    const key = getPersonaKey(auth);

    // 1. Check Cooldown — return cached result immediately if fresh enough
    const existing = await readPersonaData(key);
    if (existing) {
      const lastGenerated = new Date(existing.lastGenerated).getTime();
      if (Date.now() - lastGenerated < COOLDOWN_MS) {
        console.log(`[Persona] Cooldown active for ${key}. Returning cached result.`);
        return NextResponse.json({ ...existing, cached: true });
      }
    }

    if (!(await isWithinLimit(`persona:visitor:${getVisitorKey(request.headers)}`, HOURLY_PER_VISITOR, HOUR_SECONDS))) return tooMany();

    // 2. Text Analysis with Gemini (fast phase — returned to client immediately)
    const devLimit = process.env.DEV_LIMIT ? parseInt(process.env.DEV_LIMIT, 10) : Infinity;
    const releases = await getNewestRecords(auth, Math.min(PERSONA_RECORDS, devLimit));
    if (releases.length === 0) {
      return NextResponse.json({ error: 'No records in this collection' }, { status: 422 });
    }
    // Shuffled, so the order they were added in does not weigh in the analysis
    const analysisSnapshot = [...releases].sort(() => Math.random() - 0.5).map(r => ({
      id: r.id,
      artist: r.basic_information.artists.map(a => a.name).join(', '),
      title: r.basic_information.title,
      genres: r.basic_information.genres,
      styles: r.basic_information.styles,
    }));

    const textPrompt = `
      Analyze this record collection metadata.
      Collection Snapshot: ${JSON.stringify(analysisSnapshot)}

      Provide a clinical yet poetic musical persona profile.
      - TONE: Professional Music Critic (Pitchfork/The Wire). Incisive and sharp.
      - STYLE: Avoid "Ah, the...", "You are someone who...", or conversational filler.
      - PERSPECTIVE: Focus on the archetypal "soul" of the collection. Use rhythmic, sophisticated language.

      Return ONLY a JSON object:
      {
        "title": "A precise scene-specific label. Format: 'The [specific genre/era/geography] [concrete noun]'. No subtitles, no colons, no abstract words like 'sonic', 'echoes', 'frequencies', 'journey'. Examples: 'The Kosmische Excavator', 'The Bristol Bass Fundamentalist', 'The Belgische Post-Punk Archivist'.",
        "description": "An incisive editorial review of the musical profile.",
        "microScenes": [
          { "id": 1, "title": "Specific Scene Name", "description": "Analysis", "tags": ["A", "B"], "color": "primary", "signatureRecordId": 12345 }
        ],
        "signatureRecordId": 12345,
        "malePrompt": "Illustrated artistic portrait of a male music listener who embodies this collection's vibe. Mood: confident, passionate, absorbed in music — never sad, melancholic or brooding. Style: graphic novel cover art, painterly, not photorealistic. No text.",
        "femalePrompt": "Illustrated artistic portrait of a female music listener who embodies this collection's vibe. Mood: confident, passionate, absorbed in music — never sad, melancholic or brooding. Style: graphic novel cover art, painterly, not photorealistic. No text."
      }

      For microScenes: return exactly ${SCENE_COUNT} scenes, the most defining ones.
      For signatureRecordId: the single record that best crystallises the entire persona. Must be an id from the collection snapshot.
      For each microScene's signatureRecordId: the record that best represents that specific sub-scene. Must be an id from the collection snapshot. Each scene should have a different record.
    `;

    // Counted last, so only what really goes to Gemini uses it up
    if (!(await isWithinLimit('persona:everyone', DAILY_FOR_EVERYONE, 24 * HOUR_SECONDS))) {
      console.warn('[Persona] Daily limit reached');
      return tooMany();
    }

    console.log(`[Gemini:text] → sending prompt for ${key} (${analysisSnapshot.length} releases)`);
    const textT0 = Date.now();
    const textResult = await textModel.generateContent({
      contents: [{ role: 'user', parts: [{ text: textPrompt }] }],
      // thinkingBudget limits chain-of-thought reasoning — cuts latency for structured JSON tasks.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      generationConfig: { thinkingConfig: { thinkingBudget: 1500 } } as any,
    });
    console.log(`[Gemini:text] ← received in ${Date.now() - textT0}ms`);
    const textData = JSON.parse(textResult.response.text().match(/\{[\s\S]*\}/)![0]) as GeminiTextResponse;

    // Build a lookup map for O(1) resolution
    const releaseById = new Map(releases.map(r => [r.id, r]));

    const resolveRecord = (id: number) => {
      const match = releaseById.get(id);
      if (!match) return null;
      return {
        artist: match.basic_information.artists.map(a => a.name).join(', '),
        title: match.basic_information.title,
        cover: match.basic_information.cover_image ?? null,
      };
    };

    const signatureResolved = resolveRecord(textData.signatureRecordId ?? 0);
    const signatureRecord = signatureResolved ? { artist: signatureResolved.artist, title: signatureResolved.title } : null;
    const signatureCover = signatureResolved?.cover ?? null;

    // Resolve per-scene signature records
    const microScenes = (textData.microScenes ?? []).slice(0, SCENE_COUNT).map((scene: MicroScene) => {
      const resolved = resolveRecord(scene.signatureRecordId ?? 0);
      return {
        ...scene,
        signatureRecord: resolved ? { artist: resolved.artist, title: resolved.title } : null,
        signatureCover: resolved?.cover ?? null,
      };
    });

    const partialPersona = {
      ...textData,
      microScenes,
      signatureRecord,
      signatureCover,
      images: { male: null, female: null },
      imagesReady: false,
      lastGenerated: new Date().toISOString(),
    };

    // Save partial result so the images endpoint can read the prompts
    await writePersonaData(key, partialPersona as Parameters<typeof writePersonaData>[1]);

    return NextResponse.json(partialPersona);

  } catch (error) {
    return discogsErrorResponse(error, 'Persona');
  }
}
