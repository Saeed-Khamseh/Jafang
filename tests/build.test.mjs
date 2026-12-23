import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const dist = resolve('dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');

test('landing page identifies Persian language and RTL direction', () => {
  assert.match(html, /<html\b[^>]*lang="fa"[^>]*dir="rtl"/);
});

test('landing page contains the brand, motto, and loading status', () => {
  assert.match(html, /<h1 id="wordmark"><span>جفنگ<\/span>/);
  assert.ok(html.includes('چون قافیه تنگ آید، شاعر به جفنگ آید.'));
  assert.match(html, /<progress id="download"/);
});

test('built assets resolve beneath the GitHub Pages repository base', () => {
  const assets = [...html.matchAll(/(?:src|href)="(\/Jafang\/assets\/[^"]+)"/g)];
  assert.ok(assets.some(([, path]) => path.endsWith('.js')));
  assert.ok(assets.some(([, path]) => path.endsWith('.css')));
  for (const [, path] of assets) {
    assert.ok(existsSync(resolve(dist, path.slice('/Jafang/'.length))), path);
  }
  assert.doesNotMatch(html, /src="\/src\//);
  assert.doesNotMatch(html, /<(?:script|link)\b[^>]*(?:src|href)="https?:\/\//);
});

test('PWA manifest is scoped to the app and includes installable icons and complete shell', () => {
  const manifest = JSON.parse(readFileSync(resolve(dist,'manifest.webmanifest'),'utf8'));
  assert.equal(manifest.start_url,'./'); assert.equal(manifest.scope,'./'); assert.equal(manifest.display,'standalone');
  assert.ok(manifest.icons.some(i=>i.sizes==='192x192'));
  assert.ok(manifest.icons.some(i=>i.sizes==='512x512' && i.purpose==='maskable'));
  const worker=readFileSync(resolve(dist,'sw.js'),'utf8');
  for(const icon of manifest.icons) {
    const png=readFileSync(resolve(dist,icon.src));
    assert.equal(png.readUInt32BE(16),Number(icon.sizes.split('x')[0]));
    assert.equal(png.readUInt32BE(20),Number(icon.sizes.split('x')[1]));
    assert.ok(worker.includes(icon.src));
  }
  assert.ok(worker.includes('index.html')); assert.ok(!worker.includes('__SHELL_ASSETS__'));
});
