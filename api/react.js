import { EMOJIS, readBody, readFeed, saveReaction, send, storeReady } from './_store.js';

// POST /api/react  → a viewer reacts to the player who is on stage now.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (!storeReady()) return send(res, 503, { error: 'Live database is not connected.' });
  try {
    const { playerId, voter, emoji } = await readBody(req);
    if (!EMOJIS.includes(emoji) || !/^[a-z0-9]{8,40}$/.test(String(voter))) return send(res, 400, { error: 'Bad reaction.' });
    const feed = JSON.parse((await readFeed()) || 'null');
    if (!feed?.live || feed.playerId == null || String(feed.playerId) !== String(playerId)) return send(res, 409, { error: 'That player is no longer on stage.' });
    await saveReaction(feed.playerId, voter, emoji);
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
