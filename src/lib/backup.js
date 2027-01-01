// A copy of the auction is kept before every reset, so a reset done by mistake can be undone.
const KEY = 'apl-auction-backup';
const KEEP = 3; // newest first

export function listBackups() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((b) => b?.state?.phase) : [];
  } catch {
    return [];
  }
}

/** Saves { state, log }. Returns false if the browser could not store it. */
export function saveBackup({ state, log }) {
  const list = [{ at: Date.now(), state, log }, ...listBackups()].slice(0, KEEP);
  // If storage is full, drop the oldest copies but never the new one.
  for (; list.length; list.pop()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch { /* try again with fewer */ }
  }
  return false;
}
