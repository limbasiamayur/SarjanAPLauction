import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// Vercel runs the files in api/ when the site is hosted. This does the same on your own computer,
// so the admin login works with `npm run dev`. The user name and password come from .env.local.
function localApi(mode) {
  const use = (server) => {
    const env = loadEnv(mode, process.cwd(), '');
    for (const key of ['ADMIN_USER', 'ADMIN_PASSWORD']) if (env[key]) process.env[key] = env[key];
    // Without an online database, the live feed is kept in memory while the app is running.
    process.env.LIVE_MEMORY ||= '1';
    server.middlewares.use(async (req, res, next) => {
      const name = req.url.match(/^\/api\/(login|state|react|stats)(?:\?|$)/)?.[1];
      if (!name) return next();
      try {
        const { default: handler } = await import(pathToFileURL(resolve('api', `${name}.js`)).href);
        await handler(req, res);
      } catch (e) {
        next(e);
      }
    });
  };
  return { name: 'local-api', configureServer: use, configurePreviewServer: use };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localApi(mode)],
  build: { chunkSizeWarningLimit: 1000 },
}));
