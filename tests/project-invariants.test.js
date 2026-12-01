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


test('GLB baseline exists and records the inspected source geometry', () => {
  const baseline = fs.readFileSync('docs/glb-baseline.txt', 'utf8');
  assert.match(baseline, /Nodes:\s+30/);
  assert.match(baseline, /Meshes:\s+30/);
  assert.match(baseline, /Mesh primitives:\s+31/);
  assert.match(baseline, /Materials:\s+22/);
  assert.match(baseline, /Textures:\s+0/);
  assert.match(baseline, /Images:\s+0/);
  assert.match(baseline, /09a0d21297c552fc03f5a13821dd66bed3766cf10c51156d06362826be9467a8/);
});

test('compression pipeline keeps source model as production fallback', () => {
  const script = fs.readFileSync('scripts/compress-glb.mjs', 'utf8');
  const main = fs.readFileSync('src/main.js', 'utf8');
  assert.match(script, /dedup/);
  assert.match(script, /prune/);
  assert.match(script, /draco/);
  assert.match(script, /gltf-transform.*validate|run\(\['validate'/s);
  assert.match(main, /get\('glb'\)/);
  assert.match(main, /mode === 'original'/);
  assert.match(main, /ORIGINAL_MODEL_URL/);
});


test('release version is consistent across HTML, application and Service Worker', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const html = fs.readFileSync('index.html', 'utf8');
  const changelog = fs.readFileSync('changelog.html', 'utf8');
  const main = fs.readFileSync('src/main.js', 'utf8');
  const sw = fs.readFileSync('sw.js', 'utf8');
  assert.ok(html.includes(`<meta name="build-version" content="${pkg.version}">`));
  assert.ok(changelog.includes(`<meta name="build-version" content="${pkg.version}">`));
  assert.ok(main.includes(`const APP_VERSION = '${pkg.version}';`));
  assert.ok(sw.includes(`seven-speed-shell-v${pkg.version}-r2`));
});

test('original GLB is the active rollout fallback until compression is reviewed', () => {
  const flags = JSON.parse(fs.readFileSync('feature-flags.json', 'utf8'));
  assert.equal(flags.optimizedModelEnabled, false);
  assert.equal(fs.existsSync('assets/seven-speed-car.glb'), true);
});


test('v1.10.0 removes saved-angle and shared-view-link controls', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const main = fs.readFileSync('src/main.js', 'utf8');
  assert.doesNotMatch(html, /save-view-preset|restore-view-preset|copy-view-link/);
  assert.doesNotMatch(main, /function saveFavoriteView|function restoreFavoriteView|function copyCurrentViewLink/);
  assert.doesNotMatch(main, /searchParams\.get\('view'\)/);
  assert.doesNotMatch(fs.readFileSync('src/i18n.js', 'utf8'), /saveViewPreset|restoreViewPreset|copyViewLink|viewPresetSaved|viewLinkCopied/);
});

test('v1.10.0 provides quick views, zoom reset, grid control and diagnostics', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const main = fs.readFileSync('src/main.js', 'utf8');
  for (const id of ['quick-view-front','quick-view-side','quick-view-top','zoom-reset','grid-toggle','copy-diagnostics','reading-progress','back-to-top']) assert.match(html, new RegExp(`id="${id}"`));
  for (const feature of ['copyDiagnostics','alignViewToAxis','updateScrollChrome']) assert.match(main, new RegExp(`function ${feature}|const ${feature}`));
});
