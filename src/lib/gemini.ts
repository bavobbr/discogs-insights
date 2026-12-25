import { GoogleGenerativeAI, type GenerativeModel } from '@google/generative-ai';

/** Null when no key is configured. The address is overridden by the e2e tests, which run against a mock server. */
export function getGeminiModel(model: string): GenerativeModel | null {
  const key = process.env.GEMINI_KEY;
  if (!key) return null;
  return new GoogleGenerativeAI(key).getGenerativeModel({ model }, { apiVersion: 'v1beta', baseUrl: process.env.GEMINI_API_URL || undefined });
}
