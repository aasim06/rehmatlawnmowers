import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const swPath = path.join(distDir, 'sw.js');

if (!fs.existsSync(distDir) || !fs.existsSync(swPath)) {
  console.warn('⚠️ dist/sw.js not found; skipping offline precache injection.');
  process.exit(0);
}

const walk = (dir, base = '') => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(walk(full, rel));
    } else {
      files.push(`/${rel.replace(/\\/g, '/')}`);
    }
  }
  return files;
};

const distFiles = walk(distDir).filter(
  (file) =>
    file !== '/sw.js' &&
    !file.endsWith('.map') &&
    (file === '/index.html' ||
      file === '/favicon.svg' ||
      file.startsWith('/js/') ||
      file.startsWith('/css/') ||
      file.startsWith('/fonts/') ||
      file.startsWith('/images/') ||
      file.startsWith('/assets/'))
);

const precacheList = Array.from(new Set(['/', '/index.html', '/favicon.svg', ...distFiles]));
const versionTag = `rehmat-erp-cache-${Date.now()}`;

let swContent = fs.readFileSync(swPath, 'utf-8');
swContent = swContent
  .replace(/const CACHE_NAME = ['"`][^'"`]+['"`];/, `const CACHE_NAME = '${versionTag}';`)
  .replace(/const PRECACHE_URLS = \[[\s\S]*?\];/, `const PRECACHE_URLS = ${JSON.stringify(precacheList, null, 2)};`);

fs.writeFileSync(swPath, swContent, 'utf-8');
console.log(`✅ Injected ${precacheList.length} assets into dist/sw.js (${versionTag})`);
