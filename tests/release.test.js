// Cohérence d'une version publiée. Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { version } = JSON.parse(read('package.json'));

test('même version dans package.json, sw.js, index.html et CITATION.cff', () => {
  assert.match(read('sw.js'), new RegExp(`VERSION = '${version}'`));
  assert.match(read('CITATION.cff'), new RegExp(`version: ${version}`));
  const refs = [...read('index.html').matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(refs.length > 10);
  for (const r of refs) assert.ok(r.endsWith(`?v=${version}`), r);
});
test('hors ligne : tous les fichiers chargés sont dans le cache, et existent', () => {
  const sw = read('sw.js'), core = [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  for (const f of core) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
  for (const m of read('index.html').matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)/g)) assert.ok(core.includes(m[1]), m[1]);
});
