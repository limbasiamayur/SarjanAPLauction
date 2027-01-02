import { createHmac } from 'node:crypto';

// Tiny storage layer for the live viewer feed: Upstash Redis over its REST API (no extra packages).
// Vercel's Upstash / KV integration sets one of these pairs of environment variables.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'apl-live-2026';

// Local testing only: LIVE_MEMORY=1 keeps the feed in memory instead of Redis.
const memory = { value: null, owner: null, undo: null, seen: 0, reacts: new Map(), tries: new Map(), online: new Map(), visitors: new Set(), peak: 0, cards: {}, devices: {}, reacted: {}, timeline: {}, watched: 0, link: new Set(), made: new Set() };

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

// Keeps the viewer's choice for this player, and a running count of each emoji per player for the
// admin screen. ARGV: voter, emoji, player
const REACT = `local old = redis.call('HGET', KEYS[1], ARGV[1])
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('EXPIRE', KEYS[1], 3600)
if old ~= ARGV[2] then
  if old then redis.call('HINCRBY', KEYS[2], ARGV[3] .. ':' .. old, -1) end
  redis.call('HINCRBY', KEYS[2], ARGV[3] .. ':' .. ARGV[2], 1)
end
return 1`;

/** One reaction per viewer per player: choosing another emoji replaces the earlier one. */
export async function saveReaction(playerId, voter, emoji) {
  const key = reactKey(playerId);
  if (!URL_ && process.env.LIVE_MEMORY === '1') {
    if (!memory.reacts.has(key)) memory.reacts.set(key, new Map());
    const old = memory.reacts.get(key).get(voter);
    memory.reacts.get(key).set(voter, emoji);
    if (old !== emoji) {
      if (old) memory.reacted[`${playerId}:${old}`] -= 1;
      memory.reacted[`${playerId}:${emoji}`] = (memory.reacted[`${playerId}:${emoji}`] || 0) + 1;
    }
    return;
  }
  await redis(['EVAL', REACT, '2', key, REACTED_KEY, voter, emoji, String(playerId)]);
}

export async function reactionCounts(playerId) {
  const values = !URL_ && process.env.LIVE_MEMORY === '1'
    ? [...(memory.reacts.get(reactKey(playerId))?.values() || [])]
    : await redis(['HVALS', reactKey(playerId)]);
  const counts = {};
  for (const v of values || []) counts[v] = (counts[v] || 0) + 1;
  return counts;
}

// ---- Viewer activity: anonymous counts for the admin screen ----
export const CARD_ACTIONS = ['created', 'downloaded', 'shared'];
const ONLINE_KEY = `${KEY}:view:online`; // visitor -> time last heard from
const VISITORS_KEY = `${KEY}:view:all`;
const PEAK_KEY = `${KEY}:view:peak`;
const CARDS_KEY = `${KEY}:view:cards`;
const REACTED_KEY = `${KEY}:view:reacted`; // 'player:emoji' -> count
const DEVICES_KEY = `${KEY}:view:devices`; // e.g. 'os:Android' -> visitors
const TIMELINE_KEY = `${KEY}:view:timeline`; // start of each 5 minutes -> most watching in it
const WATCHED_KEY = `${KEY}:view:watched`; // milliseconds watched, all visitors together
const LINK_KEY = `${KEY}:view:link`; // visitors who came through the image maker link
const MADE_KEY = `${KEY}:view:made`; // 'team|player' whose image was downloaded or shared
const ONLINE_MS = 150000; // a page says hello every minute; after this long without one it has gone
export const SLOT_MS = 300000;
const MAX_VISITORS = 5000; // stops made-up visitors filling the database
const MAX_MADE = 1000;

// ARGV: time now, time before which a visitor has gone, visitor ('' for the report only), start of
// this 5 minutes, then the device fields, counted only the first time a visitor is seen
const VISIT = `if ARGV[3] ~= '' then
  local before = tonumber(redis.call('ZSCORE', KEYS[1], ARGV[3]) or '0')
  if before > tonumber(ARGV[2]) then redis.call('INCRBY', KEYS[6], tonumber(ARGV[1]) - before) end
  redis.call('ZADD', KEYS[1], ARGV[1], ARGV[3])
  if redis.call('SCARD', KEYS[2]) < ${MAX_VISITORS} then if redis.call('SADD', KEYS[2], ARGV[3]) == 1 then for i = 5, #ARGV do redis.call('HINCRBY', KEYS[4], ARGV[i], 1) end end end
end
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[2])
local now = redis.call('ZCARD', KEYS[1])
local peak = tonumber(redis.call('GET', KEYS[3]) or '0')
if now > peak then peak = now redis.call('SET', KEYS[3], now) end
if now > tonumber(redis.call('HGET', KEYS[5], ARGV[4]) or '0') then redis.call('HSET', KEYS[5], ARGV[4], now) end
return {now, peak, redis.call('SCARD', KEYS[2])}`;

export async function saveVisit(visitor = '', device, fromLink = false) {
  const now = Date.now();
  const slot = String(now - (now % SLOT_MS));
  const fields = device ? Object.entries(device).map(([k, v]) => `${k}:${v}`) : [];
  if (inMemory()) {
    if (visitor) {
      const before = memory.online.get(visitor) || 0;
      if (before > now - ONLINE_MS) memory.watched += now - before;
      memory.online.set(visitor, now);
      if (memory.visitors.size < MAX_VISITORS && !memory.visitors.has(visitor)) {
        memory.visitors.add(visitor);
        for (const f of fields) memory.devices[f] = (memory.devices[f] || 0) + 1;
      }
      if (fromLink) memory.link.add(visitor);
    }
    for (const [v, at] of memory.online) if (at <= now - ONLINE_MS) memory.online.delete(v);
    memory.peak = Math.max(memory.peak, memory.online.size);
    if (memory.online.size > (memory.timeline[slot] || 0)) memory.timeline[slot] = memory.online.size;
    return [memory.online.size, memory.peak, memory.visitors.size];
  }
  const counts = await redis(['EVAL', VISIT, '6', ONLINE_KEY, VISITORS_KEY, PEAK_KEY, DEVICES_KEY, TIMELINE_KEY, WATCHED_KEY, String(now), String(now - ONLINE_MS), visitor, slot, ...fields]);
  if (fromLink && visitor && counts[2] < MAX_VISITORS) await redis(['SADD', LINK_KEY, visitor]);
  return counts;
}

export async function saveCardEvent(action, style, player) {
  const field = `${action}:${style}`;
  const saved = action !== 'created' && player;
  if (inMemory()) {
    memory.cards[field] = (memory.cards[field] || 0) + 1;
    if (saved && memory.made.size < MAX_MADE) memory.made.add(player);
    return;
  }
  await redis(['HINCRBY', CARDS_KEY, field, '1']);
  if (saved && (await redis(['SCARD', MADE_KEY])) < MAX_MADE) await redis(['SADD', MADE_KEY, player]);
}

// Redis answers a hash as [field, value, field, value, ...].
const pairs = (list) => Object.fromEntries((list || []).reduce((out, x, i, all) => (i % 2 ? out : [...out, [x, Number(all[i + 1])]]), []));
const hash = async (key) => pairs(await redis(['HGETALL', key]));

export async function readActivity() {
  const [watching, peak, visitors] = await saveVisit();
  const counts = { watching, peak, visitors };
  if (inMemory()) {
    return { ...counts, cards: memory.cards, reacted: memory.reacted, devices: memory.devices, timeline: memory.timeline, watchedMs: memory.watched, link: memory.link.size, made: [...memory.made] };
  }
  const [cards, reacted, devices, timeline, watched, link, made] = await Promise.all([
    hash(CARDS_KEY), hash(REACTED_KEY), hash(DEVICES_KEY), hash(TIMELINE_KEY),
    redis(['GET', WATCHED_KEY]), redis(['SCARD', LINK_KEY]), redis(['SMEMBERS', MADE_KEY]),
  ]);
  return { ...counts, cards, reacted, devices, timeline, watchedMs: Number(watched) || 0, link, made: made || [] };
}

export async function resetActivity() {
  if (inMemory()) {
    memory.visitors.clear(); memory.link.clear(); memory.made.clear();
    Object.assign(memory, { peak: 0, watched: 0, cards: {}, reacted: {}, devices: {}, timeline: {} });
    return;
  }
  await redis(['DEL', VISITORS_KEY, PEAK_KEY, CARDS_KEY, REACTED_KEY, DEVICES_KEY, TIMELINE_KEY, WATCHED_KEY, LINK_KEY, MADE_KEY]);
}
