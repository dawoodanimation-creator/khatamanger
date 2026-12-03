import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const htmlPath = resolve(process.cwd(), 'dist/index.html');
const html = readFileSync(htmlPath, 'utf8');

// Match any <script ...> tag that does NOT have a src= attribute
const inlineScriptRe = /<script(?![^>]*\bsrc=)[^>]*>/i;
if (inlineScriptRe.test(html)) {
  console.error('ERROR: dist/index.html contains an inline <script> tag, which violates CSP script-src \'self\'.');
  process.exit(1);
}

console.log('CSP check passed: no inline <script> in dist/index.html');
