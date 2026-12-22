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
  assert.match(html, /<h1>جفنگ/);
  assert.ok(html.includes('چون قافیه تنگ آید، شاعر به جفنگ آید.'));
  assert.ok(html.includes('در حال بارگیری واژه‌نامه'));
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
