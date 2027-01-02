// Live feed: the admin's browser publishes the auction to /api/state; viewers poll it.
import { useEffect, useRef, useState } from 'react';
import { currentPlayer } from './auction.js';

const CREDS_KEY = 'apl-admin-login';

export function savedLogin() {
  try { return JSON.parse(localStorage.getItem(CREDS_KEY)); } catch { return null; }
}
const keepLogin = (creds) => localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
export function forgetLogin() { localStorage.removeItem(CREDS_KEY); }

/** True only if the server says the login is wrong. No connection keeps the auction running. */
export async function loginRejected(creds) {
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creds) });
    if (r.ok) keepLogin(Object.assign(creds, { trust: (await r.json()).trust }));
    return r.status === 401;
  } catch {
    return false;
  }
}

export async function login(user, password) {
  let r;
  try {
    r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, password }) });
  } catch {
    throw new Error('No internet connection.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Login failed (${r.status}).`);
  const creds = { user, password, trust: data.trust };
  keepLogin(creds);
  return { creds, live: data.live };
}

const DEVICE_KEY = 'apl-device-id';

/** A random name for this browser, so the server knows which computer has control. */
export function deviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

async function adminPost(creds, extra) {
  const r = await fetch('/api/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...creds, device: deviceId(), ...extra }),
    signal: AbortSignal.timeout?.(8000),
  });
  if (r.status === 401 || r.status === 400) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** { feed, owner }: the auction as the server last received it, and who has control. Throws without internet. */
export const fetchOnlineCopy = (creds) => adminPost(creds, { read: true });
/** Takes control from any other computer and returns { feed }. */
export const takeControl = (creds) => adminPost(creds, { take: true });
/** True if another computer has control. */
export async function controlLost(creds) {
  const data = await adminPost(creds, { check: true });
  return Boolean(data?.owner) && data.owner !== deviceId();
}

/**
 * Publishes { state, preview } whenever it changes. Only one request is in flight at a time and the
 * newest data is always sent last, so an older update can never overwrite a newer one.
 * Retries every 3 s while it fails.
 * Returns 'off' (not logged in), 'sending', 'live', 'error', 'taken' (another computer has control)
 * or 'denied' (wrong password).
 */
export function usePublisher(creds, state, preview, live, photos, savedAt, log, history, done, cards) {
  const [status, setStatus] = useState(creds ? 'sending' : 'off');
  const box = useRef({ data: null, version: 0, sent: 0, busy: false, timer: null, creds: null });
  const b = box.current;
  b.creds = creds;

  useEffect(() => {
    b.data = { state, preview, live, photos, done, cards, savedAt, log, history: history?.slice(-5), playerId: state.phase === 'auction' ? currentPlayer(state)?.id ?? null : null };
    b.version += 1;
    if (!creds) { setStatus('off'); return; }

    const pump = async () => {
      if (b.busy || !b.creds || b.sent === b.version) return;
      b.busy = true;
      const version = b.version;
      try {
        const r = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...b.creds, ...b.data, device: deviceId() }),
          // A request that hangs on bad internet must not block every later update.
          signal: AbortSignal.timeout?.(8000),
        });
        if (r.status === 401) { setStatus('denied'); return; } // password changed: log in again
        if (r.status === 409) { setStatus('taken'); return; }
        if (!r.ok) throw new Error(String(r.status));
        b.sent = version;
        setStatus('live');
      } catch {
        setStatus('error');
        clearTimeout(b.timer);
        b.timer = setTimeout(pump, 3000);
        return;
      } finally {
        b.busy = false;
      }
      if (b.sent !== b.version) pump(); // something changed while sending
    };
    clearTimeout(b.timer);
    b.timer = setTimeout(pump, 200);
  }, [b, creds, state, preview, live, photos, savedAt, log, history, done, cards]);

  useEffect(() => () => clearTimeout(b.timer), [b]);
  return status;
}

/** Viewer side: polls the live feed. Returns { feed, error }. */
export function useLiveFeed(intervalMs = 1000) {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let stop = false;
    let timer;
    let lastKey = '';
    const poll = async () => {
      try {
        const r = await fetch('/api/state', { cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const data = await r.json();
        if (!stop) {
          setError(false);
          const key = JSON.stringify([data.at, data.live, data.reactions]);
          if (key !== lastKey) { lastKey = key; setFeed(data); }
        }
      } catch {
        if (!stop) setError(true);
      }
      if (!stop) timer = setTimeout(poll, intervalMs);
    };
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [intervalMs]);
  return { feed, error };
}
