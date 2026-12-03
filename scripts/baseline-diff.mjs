import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');

const ROUTES = [
  '/',
  '/customers',
  '/customers/new',
  '/items',
  '/items/new',
  '/stock/entry',
  '/stock/movements',
  '/sales',
  '/sales/new',
  '/invoices',
  '/expenses',
  '/expenses/new',
  '/expenses/reports',
  '/summary',
  '/accounting-reports',
  '/settings',
  '/settings/backup',
  '/settings/categories',
];

const PORT = 4188;
const BASE_URL = `http://localhost:${PORT}`;

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  shell: true,
  stdio: 'ignore',
});

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('Server did not start');
}

try {
  await waitForServer(BASE_URL);
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });

  const rows = [];
  for (const width of [360, 1280]) {
    for (const lang of ['en', 'ur']) {
      for (const theme of ['light', 'dark']) {
        const ctx = await browser.newContext({ viewport: { width, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
        const skip = page.getByRole('button', { name: 'Skip' });
        if (await skip.isVisible().catch(() => false)) await skip.click();

        if (lang === 'ur' || theme === 'dark') {
          await page.goto(`${BASE_URL}/settings`, { waitUntil: 'networkidle' });
          if (lang === 'ur') {
            await page.getByRole('button', { name: /Language/i }).click();
            await page.getByRole('button', { name: /اردو/i }).click();
            await page.waitForTimeout(150);
          }
          if (theme === 'dark') {
            await page.getByRole('switch', { name: /Dark|ڈارک/i }).click();
            await page.waitForTimeout(150);
          }
        }

        for (const route of ROUTES) {
          await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
          await page.waitForTimeout(120);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 1
          );
          rows.push({ width, lang, theme, route, overflow });
        }
        await ctx.close();
      }
    }
  }

  await browser.close();
  const failures = rows.filter(r => r.overflow);
  console.log(`baseline:diff checked ${rows.length} route/viewport/locale/theme combinations; overflowFailures=${failures.length}`);
  for (const route of ROUTES) {
    const rRows = rows.filter(r => r.route === route);
    const bad = rRows.filter(r => r.overflow).length;
    console.log(`  ${route.padEnd(22)} | ${rRows.length} checks | overflow=${bad}`);
  }
  if (failures.length > 0) process.exit(1);
} finally {
  server.kill();
}
