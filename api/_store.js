// Tiny storage layer for the live viewer feed: Upstash Redis over its REST API (no extra packages).
// Vercel's Upstash / KV integration sets one of these pairs of environment variables.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'apl-live-2026';

// Local testing only: LIVE_MEMORY=1 keeps the feed in memory instead of Redis.
const memory = { value: null, reacts: new Map() };

export const EMOJIS = ['👏', '🔥', '😍', '😮', '😂', '🎉'];
const reactKey = (playerId) => `${KEY}:react:${playerId}`;

export const storeReady = () => Boolean((URL_ && TOKEN) || process.env.LIVE_MEMORY === '1');

async function redis(command) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error(`Redis error ${r.status}`);
  return (await r.json()).result;
}

export async function readFeed() {
  if (!URL_ && process.env.LIVE_MEMORY === '1') return memory.value;
  return redis(['GET', KEY]);
}

export async function writeFeed(json) {
  if (!URL_ && process.env.LIVE_MEMORY === '1') { memory.value = json; return; }
  await redis(['SET', KEY, json]);
}

/** Checks the admin login against the ADMIN_USER / ADMIN_PASSWORD environment variables. */
export function isAdmin(user, password) {
  const U = process.env.ADMIN_USER || 'admin';
  const P = process.env.ADMIN_PASSWORD;
  return Boolean(P) && String(user || '').trim().toLowerCase() === U.toLowerCase() && password === P;
}

export async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

export function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

/** One reaction per viewer per player: choosing another emoji replaces the earlier one. */
export async function saveReaction(playerId, voter, emoji) {
  const key = reactKey(playerId);
  if (!URL_ && process.env.LIVE_MEMORY === '1') {
    if (!memory.reacts.has(key)) memory.reacts.set(key, new Map());
    memory.reacts.get(key).set(voter, emoji);
    return;
  }
  await redis(['HSET', key, voter, emoji]);
  await redis(['EXPIRE', key, 3600]);
}

export async function reactionCounts(playerId) {
  const values = !URL_ && process.env.LIVE_MEMORY === '1'
    ? [...(memory.reacts.get(reactKey(playerId))?.values() || [])]
    : await redis(['HVALS', reactKey(playerId)]);
  const counts = {};
  for (const v of values || []) counts[v] = (counts[v] || 0) + 1;
  return counts;
}
