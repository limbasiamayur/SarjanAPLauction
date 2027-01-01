import { isAdmin, readBody, readFeed, send, storeReady, writeFeed, reactionCounts } from './_store.js';

// GET  /api/state  → latest live auction (for viewers). Cached by Vercel's CDN for 1 second,
//                    so hundreds of viewers cost about one database read per second.
// POST /api/state  → admin publishes the latest auction state.
export default async function handler(req, res) {
  if (!storeReady()) return send(res, 503, { error: 'Live database is not connected.' });
  try {
    if (req.method === 'GET') {
      const raw = await readFeed();
      const feed = raw ? JSON.parse(raw) : null;
      let out = { state: null, live: false, at: feed?.at };
      // Nothing is sent to anyone until the auctioneer switches the viewer page on.
      if (feed?.live) out = { ...feed, reactions: feed.playerId == null ? {} : await reactionCounts(feed.playerId) };
      return send(res, 200, out, {
        // Browsers never cache (always fresh); Vercel's CDN shares one copy for 1 second.
        'Cache-Control': 'no-store',
        'Vercel-CDN-Cache-Control': 'max-age=1',
      });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (!isAdmin(body.user, body.password)) return send(res, 401, { error: 'Not logged in as admin.' });
      if (!body.state || typeof body.state !== 'object') return send(res, 400, { error: 'Missing state.' });
      // Final results stay on show: a fresh or reset admin screen does not wipe them. Starting a new auction replaces them.
      if (body.state.phase === 'import') {
        const current = await readFeed();
        const old = current && JSON.parse(current);
        if (old?.state?.phase === 'results') {
          const switches = { live: Boolean(body.live), photos: Boolean(body.photos) };
          if (Boolean(old.live) !== switches.live || Boolean(old.photos) !== switches.photos) await writeFeed(JSON.stringify({ ...old, ...switches, at: Date.now() }));
          return send(res, 200, { ok: true, kept: true });
        }
      }
      const feed = { state: body.state, preview: body.preview || null, live: Boolean(body.live), photos: Boolean(body.photos), playerId: body.playerId ?? null, at: Date.now() };
      await writeFeed(JSON.stringify(feed));
      return send(res, 200, { ok: true, at: feed.at });
    }
    return send(res, 405, { error: 'Use GET or POST' });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
