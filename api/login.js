import { readBody, refuseAdmin, send, storeReady, trustToken } from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (!process.env.ADMIN_PASSWORD) return send(res, 503, { error: 'ADMIN_PASSWORD is not set on the server.' });
  const body = await readBody(req).catch(() => ({}));
  const refused = await refuseAdmin(req, body);
  if (refused) return send(res, refused.status, { error: refused.error });
  return send(res, 200, { ok: true, live: storeReady(), trust: trustToken() });
}
