import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Local dev, no setup: the `/api` proxy reaches the LIVE accounts API by
// default, so `npm run dev` works without running the backend. Running the
// backend locally? Set VITE_API_PROXY_TARGET=http://localhost:3000.
// Dev server only — none of this reaches a production build.
const LIVE_API = 'https://accounts-api.empowered.vote';

/**
 * Makes a live-API cookie storable on http://localhost: drops its `Domain`
 * (so it belongs to the dev server's own host) and its `Secure` flag (Safari
 * will not store a Secure cookie over plain http, even on localhost).
 * `HttpOnly` and `SameSite` are kept: page scripts still cannot read it.
 * Copied from ev-ui `src/dev/liveApiProxy.mjs` (admin does not depend on ev-ui).
 */
function rewriteSetCookieForLocalhost(cookies: string | string[]): string[] {
  const list = Array.isArray(cookies) ? cookies : [cookies];
  return list.map((cookie) =>
    cookie
      .split(';')
      .filter((part) => !/^\s*(domain=.*|secure)\s*$/i.test(part))
      .join(';'),
  );
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiTarget = env.VITE_API_PROXY_TARGET || LIVE_API;
  if (command === 'serve') {
    console.log(
      `[admin] /api proxy → ${apiTarget}` +
        (env.VITE_API_PROXY_TARGET
          ? ' (from VITE_API_PROXY_TARGET)'
          : ' (live API; set VITE_API_PROXY_TARGET=http://localhost:3000 to use a local backend)'),
    );
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5174,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          configure: (proxy) => {
            // A browser POST carries an Origin header (http://localhost:5174)
            // that the live API's CORS list does not hold. Strip it so the API
            // treats the call as same-origin.
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
            });
            // The sign-in cookie (security audit F6-04). The live API sets it
            // for `.empowered.vote`, which a browser refuses for localhost.
            // Rewritten here, it is stored for localhost, so sign-in and the
            // start-up session check both work locally.
            proxy.on('proxyRes', (proxyRes) => {
              const cookies = proxyRes.headers['set-cookie'];
              if (cookies) proxyRes.headers['set-cookie'] = rewriteSetCookieForLocalhost(cookies);
            });
          },
        },
      },
    },
  };
});
