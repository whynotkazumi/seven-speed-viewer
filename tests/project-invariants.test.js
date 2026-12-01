import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

for (const file of ['index.html', 'changelog.html']) {
  test(`${file} has no inline style elements or style attributes`, () => {
    const html = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /<style\b/i);
    assert.doesNotMatch(html, /\sstyle\s*=/i);
  });
  test(`${file} has unique element IDs`, () => {
    const html = fs.readFileSync(file, 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(ids.length, new Set(ids).size);
  });
}

test('deployment CSP does not permit inline style attributes', () => {
  for (const file of ['_headers', 'vercel.json', 'netlify.toml', 'server.py']) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /style-src-attr\s+'unsafe-inline'/);
  }
});

test('shared preferences controller is loaded by viewer and changelog', () => {
  assert.match(fs.readFileSync('index.html', 'utf8'), /site-preferences\.js/);
  assert.match(fs.readFileSync('changelog.html', 'utf8'), /site-preferences\.js/);
});
