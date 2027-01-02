import { refuseAdmin, readBody, readFeed, send, storeReady, reactionCounts, readOwner, claimControl, publishFeed, readUndo, markSeen, seenAgo } from './_store.js';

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
      if (feed?.live) {
        const { log: _adminOnly, ...shown } = feed;
        out = { ...shown, reactions: feed.playerId == null ? {} : await reactionCounts(feed.playerId) };
      }
      return send(res, 200, out, {
        // Browsers never cache (always fresh); Vercel's CDN shares one copy for 1 second.
        'Cache-Control': 'no-store',
        'Vercel-CDN-Cache-Control': 'max-age=1',
      });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const refused = await refuseAdmin(req, body);
      if (refused) return send(res, refused.status, { error: refused.error });
      // The auctioneer's browser asks for its own copy after a restart, to recover anything it lost.
      const device = String(body.device || '');
      if (body.read) {
        const raw = await readFeed();
        return send(res, 200, { feed: raw ? JSON.parse(raw) : null, undo: JSON.parse((await readUndo()) || '[]'), owner: await readOwner(), seenAgo: await seenAgo() });
      }
      if (body.check) {
        const owner = await readOwner();
        if (owner && owner === device) await markSeen();
        return send(res, 200, { owner });
      }
      if (!device) return send(res, 400, { error: 'Refresh this page to get the latest version.' });
      if (body.take) {
        const got = await claimControl(device);
        return send(res, 200, { feed: got.feed ? JSON.parse(got.feed) : null, undo: JSON.parse(got.undo || '[]'), owner: device });
      }
      const owner = await readOwner();
      const taken = () => send(res, 409, { error: 'Another computer has control of the auction.' });
      if (owner && owner !== device) return taken();
      if (!body.state || typeof body.state !== 'object') return send(res, 400, { error: 'Missing state.' });
      // Final results stay on show: a fresh or reset admin screen does not wipe them. Starting a new auction replaces them.
      if (body.state.phase === 'import') {
        const current = await readFeed();
        const old = current && JSON.parse(current);
        if (old?.state?.phase === 'results') {
          const switches = { live: Boolean(body.live), photos: Boolean(body.photos), done: Boolean(body.done), cards: body.cards !== false };
          if (Boolean(old.live) !== switches.live || Boolean(old.photos) !== switches.photos || Boolean(old.done) !== switches.done || (old.cards !== false) !== switches.cards) if (!(await publishFeed(device, JSON.stringify({ ...old, ...switches, at: Date.now() })))) return taken();
          return send(res, 200, { ok: true, kept: true });
        }
      }
      const feed = { state: body.state, preview: body.preview || null, live: Boolean(body.live), photos: Boolean(body.photos), done: Boolean(body.done), cards: body.cards !== false, playerId: body.playerId ?? null, savedAt: Number(body.savedAt) || 0, log: Array.isArray(body.log) ? body.log : [], at: Date.now() };
      if (!(await publishFeed(device, JSON.stringify(feed), JSON.stringify(Array.isArray(body.history) ? body.history : [])))) return taken();
      return send(res, 200, { ok: true, at: feed.at });
    }
    return send(res, 405, { error: 'Use GET or POST' });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
