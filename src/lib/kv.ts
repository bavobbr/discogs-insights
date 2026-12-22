import { Redis } from '@upstash/redis';

const url = process.env.KV_REST_API_URL;
const token = process.env.KV_REST_API_TOKEN;

/** Shared key-value store (Redis). Null when it is not configured, as in local development. */
export const kv = url && token ? new Redis({ url, token, cache: 'default' }) : null;
