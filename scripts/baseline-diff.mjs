import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');

const BASELINE_DIR = 'docs/baseline';
if (!existsSync(BASELINE_DIR)) {
  console.log('No docs/baseline/ directory found.');
  process.exit(0);
}

const files = readdirSync(BASELINE_DIR).filter(f => f.endsWith('.png'));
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
    executablePath:
      'C:/Users/GNG/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe',
  });

  for (const file of files) {
    const [widthStr, , , routeName] = file.replace('.png', '').split('_');
    const width = Number(widthStr) || 360;
    const route = routeName === 'home' ? '/' : `/${routeName}`;
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    console.log(`baseline:diff ${file} (${route} @ ${width}px): overflow=${overflow}`);
    await ctx.close();
  }

  await browser.close();
} finally {
  server.kill();
}
