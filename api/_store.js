import { createHmac } from 'node:crypto';

// Tiny storage layer for the live viewer feed: Upstash Redis over its REST API (no extra packages).
// Vercel's Upstash / KV integration sets one of these pairs of environment variables.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'apl-live-2026';

// Local testing only: LIVE_MEMORY=1 keeps the feed in memory instead of Redis.
const memory = { value: null, owner: null, undo: null, seen: 0, reacts: new Map(), tries: new Map() };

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

// Only one admin computer may publish: the "owner". Each script runs as one step on Redis, so a
// computer that has just lost control cannot slip in a late update.
const OWNER_KEY = `${KEY}:owner`;
const UNDO_KEY = `${KEY}:undo`; // last few undo steps, handed to a computer that takes control
const SEEN_KEY = `${KEY}:seen`; // when the controller last contacted the server
const CLAIM = "redis.call('SET', KEYS[1], ARGV[1]) return {redis.call('GET', KEYS[2]), redis.call('GET', KEYS[3])}";
const PUBLISH = "local o = redis.call('GET', KEYS[1]) if o and o ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[1]) redis.call('SET', KEYS[2], ARGV[2]) if ARGV[3] then redis.call('SET', KEYS[3], ARGV[3]) end return 1";
const inMemory = () => !URL_ && process.env.LIVE_MEMORY === '1';

export async function readOwner() {
  return inMemory() ? memory.owner : redis(['GET', OWNER_KEY]);
}

export async function readUndo() {
  return inMemory() ? memory.undo : redis(['GET', UNDO_KEY]);
}

/** Makes this computer the controller and returns { feed, undo } as stored. */
export async function claimControl(device) {
  if (inMemory()) { memory.owner = device; memory.seen = Date.now(); return { feed: memory.value, undo: memory.undo }; }
  const [feed, undo] = await redis(['EVAL', CLAIM, '3', OWNER_KEY, KEY, UNDO_KEY, device]);
  await markSeen();
  return { feed, undo };
}

/** Saves the auction only if no other computer holds control. */
export async function publishFeed(device, json, undo) {
  if (inMemory()) {
    if (memory.owner && memory.owner !== device) return false;
    memory.owner = device; memory.value = json; memory.seen = Date.now();
    if (undo !== undefined) memory.undo = undo;
    return true;
  }
  const extra = undo === undefined ? [device, json] : [device, json, undo];
  return (await redis(['EVAL', PUBLISH, '3', OWNER_KEY, KEY, UNDO_KEY, ...extra])) === 1;
}

export async function markSeen() {
  if (inMemory()) memory.seen = Date.now();
  else await redis(['SET', SEEN_KEY, String(Date.now())]);
}

/** Milliseconds since the controller was last heard from, or null if never. */
export async function seenAgo() {
  const at = Number(inMemory() ? memory.seen : await redis(['GET', SEEN_KEY]));
  return at ? Date.now() - at : null;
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

// Wrong passwords: 5 from one internet address lock that address out for 15 minutes.
export const MAX_TRIES = 5;
export const LOCK_MINUTES = 15;

/** Handed to a browser after a correct login, so that others guessing on the same network cannot lock it out. */
export const trustToken = () => createHmac('sha256', `${TOKEN || 'local'}:${process.env.ADMIN_PASSWORD}`).update('trusted').digest('hex');

// Vercel sets these headers itself, so a visitor cannot fake them.
const addressOf = (req) => String(req.headers?.['x-real-ip'] || req.headers?.['x-forwarded-for']?.split(',')[0] || req.socket?.remoteAddress || 'unknown').trim();

/** Counts one attempt and returns { tries, wait } (wait = seconds until the count is forgotten). */
async function countTry(key) {
  if (inMemory()) {
    let e = memory.tries.get(key);
    if (!e || e.until <= Date.now()) e = { tries: 0, until: Date.now() + LOCK_MINUTES * 60000 };
    e.tries += 1;
    if (e.tries === MAX_TRIES) e.until = Date.now() + LOCK_MINUTES * 60000;
    memory.tries.set(key, e);
    return { tries: e.tries, wait: Math.ceil((e.until - Date.now()) / 1000) };
  }
  const tries = await redis(['INCR', key]);
  if (tries === 1 || tries === MAX_TRIES) await redis(['EXPIRE', key, String(LOCK_MINUTES * 60)]);
  return { tries, wait: await redis(['TTL', key]) };
}

const forgetTries = async (key) => (inMemory() ? memory.tries.delete(key) : redis(['DEL', key]));

/** Checks an admin request. Returns null if allowed, otherwise { status, error }. */
export async function refuseAdmin(req, body) {
  const correct = isAdmin(body.user, body.password);
  const wrong = { status: 401, error: 'Wrong username or password.' };
  if (correct && body.trust === trustToken()) return null;
  if (!storeReady()) return correct ? null : wrong;
  const key = `${KEY}:tries:${addressOf(req)}`;
  let count;
  try {
    count = await countTry(key);
  } catch {
    return correct ? null : wrong; // the database is down: never block the auctioneer for that
  }
  const minutes = Math.max(1, Math.ceil(count.wait / 60));
  const locked = { status: 429, error: `Too many wrong attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` };
  if (count.tries > MAX_TRIES) return locked;
  if (correct) {
    await forgetTries(key).catch(() => {});
    return null;
  }
  return count.tries === MAX_TRIES ? locked : wrong;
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
