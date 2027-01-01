import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import ViewerScreen from './components/ViewerScreen.jsx';
import { forgetLogin, loginRejected, savedLogin } from './lib/live.js';
import { loadTheme } from './lib/theme.js';

loadTheme();

// /adminstration → auctioneer (login), everything else → live viewer page.
const isAdminPage = window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/adminstration';

// Only a logged-in auctioneer can take actions. Everyone else just watches.
function Admin() {
  const [creds, setCreds] = useState(savedLogin);
  const logout = () => { forgetLogin(); setCreds(null); };
  // A saved login is checked again: a changed password logs this browser out.
  useEffect(() => {
    if (!creds) return;
    loginRejected(creds).then((rejected) => rejected && logout());
  }, [creds]);
  if (!creds) return <LoginScreen onLogin={setCreds} />;
  return <App creds={creds} onLogout={logout} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdminPage ? <Admin /> : <ViewerScreen />}
  </StrictMode>,
);
