// Finds Playwright (local install or global) and launches Chrome/Chromium.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const load = () => {
  for (const base of [import.meta.url, 'file:///opt/node22/lib/node_modules/x.js']) {
    try { return createRequire(base)('playwright'); } catch {}
  }
  throw new Error('playwright is not installed: run npm ci');
};
export async function launch(opts = {}) {
  const { chromium } = load();
  const sys = '/usr/bin/google-chrome';
  return chromium.launch({
    ...(opts.args ? { args: opts.args } : {}),
    ...(existsSync(sys) ? { executablePath: sys } : {}),
    ...(process.env.HTTPS_PROXY && !opts.local ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
  });
}
