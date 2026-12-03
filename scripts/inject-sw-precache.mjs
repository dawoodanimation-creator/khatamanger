import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist');
const assetsDir = join(distDir, 'assets');
const swPath = join(distDir, 'sw.js');

const assetFiles = readdirSync(assetsDir)
  .filter(f => /\.(js|css|woff2)$/i.test(f))
  .sort()
  .map(f => `./assets/${f}`);

const hash = createHash('sha256')
  .update(assetFiles.join('\n'))
  .digest('hex')
  .slice(0, 10);

const baseUrls = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  ...assetFiles,
];

let sw = readFileSync(swPath, 'utf8');
sw = sw.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = 'khata-cache-${hash}';`);
sw = sw.replace(
  /const PRECACHE_URLS = \[[\s\S]*?\];/,
  `const PRECACHE_URLS = ${JSON.stringify(baseUrls, null, 2)};`
);

writeFileSync(swPath, sw, 'utf8');
console.log(`SW precache injected: khata-cache-${hash} (${baseUrls.length} URLs)`);
