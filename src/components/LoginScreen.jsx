import { useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import { LogIn, AlertTriangle } from 'lucide-react';
import Logo from './Logo.jsx';
import { login } from '../lib/live.js';

export default function LoginScreen({ onLogin }) {
  const [user, setUser] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { creds } = await login(user.trim(), password);
      onLogin(creds);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="card w-full max-w-md animate-reveal overflow-hidden">
        <div className="streak h-2" />
        <div className="flex flex-col items-center p-6 sm:p-8">
          <Logo size="md" />
          <h1 className="font-display mt-4 text-3xl font-extrabold text-navy2">Auctioneer login</h1>
          <p className="mt-1 text-center text-muted">Only the auctioneer logs in. Everyone else opens the main link to watch live.</p>

          <label className="mt-6 w-full text-sm font-semibold text-navy" htmlFor="admin-user">Username</label>
          <input
            id="admin-user"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
            className="mt-1 min-h-12 w-full rounded-xl border-2 border-line bg-paper px-4 text-lg text-navy2 outline-none focus:border-blue"
          />
          <label className="mt-4 w-full text-sm font-semibold text-navy" htmlFor="admin-pass">Password</label>
          <input
            id="admin-pass"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoFocus
            className="mt-1 min-h-12 w-full rounded-xl border-2 border-line bg-paper px-4 text-lg text-navy2 outline-none focus:border-blue"
          />
          {error && (
            <div className="mt-4 flex w-full items-center gap-2 rounded-xl bg-lose/10 px-4 py-3 font-semibold text-lose">
              <AlertTriangle size={20} className="shrink-0" /> {error}
            </div>
          )}
          <button
            disabled={busy || !password}
            className="font-display mt-6 flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#C2570A] to-[#A94A06] text-2xl font-extrabold text-white shadow-[0_10px_24px_rgba(245,130,31,0.35)] disabled:opacity-40"
          >
            <LogIn size={26} /> {busy ? 'Checking…' : 'LOG IN'}
          </button>
        </div>
      </form>
      <ThemeToggle className="absolute right-3 top-3" />
    </main>
  );
}
