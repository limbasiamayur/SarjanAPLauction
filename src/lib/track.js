// Anonymous viewer activity: a random id for this browser, never a name.
export function voterId() {
  let v = localStorage.getItem('apl-voter');
  if (!v) { v = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24); localStorage.setItem('apl-voter', v); }
  return v;
}

/** Tells the server what happened. Counting must never get in the viewer's way, so errors are ignored. */
export function track(event) {
  try {
    fetch('/api/stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitor: voterId(), ...event }), keepalive: true }).catch(() => {});
  } catch { /* storage blocked: this viewer is simply not counted */ }
}

/** Says hello every minute while the page is on screen. Returns a function that stops it. */
export function countVisit(every = 60000) {
  let last = 0;
  // A link ending in ?card is the image maker link that is sent to players.
  const link = new URLSearchParams(window.location.search).has('card');
  const hello = () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < every / 2) return;
    last = Date.now();
    track({ type: 'seen', link });
  };
  hello();
  const timer = setInterval(hello, every);
  document.addEventListener('visibilitychange', hello);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', hello); };
}
