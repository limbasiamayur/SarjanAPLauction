import { CARD_ACTIONS, readActivity, readBody, refuseAdmin, resetActivity, saveCardEvent, saveVisit, send, storeReady } from './_store.js';
import { deviceOf } from './_device.js';

// POST /api/stats
//   viewers: { type: 'seen', visitor, link } while the page is open, { type: 'card', action, style, player } from the image maker
//   admin:   { type: 'report' } or { type: 'reset' } with the login
// Only counts are kept (including the kind of device and browser): no names, phone numbers or internet addresses.
export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (!storeReady()) return send(res, 503, { error: 'Live database is not connected.' });
  try {
    const body = await readBody(req);
    if (body.type === 'report' || body.type === 'reset') {
      const refused = await refuseAdmin(req, body);
      if (refused) return send(res, refused.status, { error: refused.error });
      if (body.type === 'reset') await resetActivity();
      return send(res, 200, await readActivity());
    }
    if (!/^[a-z0-9]{8,40}$/.test(String(body.visitor))) return send(res, 400, { error: 'Bad request.' });
    if (body.type === 'seen') await saveVisit(body.visitor, deviceOf(req.headers?.['user-agent']), body.link === true);
    else if (body.type === 'card' && CARD_ACTIONS.includes(body.action) && /^[a-z]{2,12}$/.test(String(body.style))) await saveCardEvent(body.action, body.style, typeof body.player === 'string' ? body.player.slice(0, 100) : '');
    else return send(res, 400, { error: 'Bad request.' });
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
