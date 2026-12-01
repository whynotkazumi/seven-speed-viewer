import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectGLB, formatReport } from './glb-metadata.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets/seven-speed-car.glb');
const output = path.join(root, 'assets/seven-speed-car.opt.glb');
const build = path.join(root, 'build/glb');
const cli = path.join(root, 'node_modules/.bin', process.platform === 'win32' ? 'gltf-transform.cmd' : 'gltf-transform');

function run(args) {
  if (!fs.existsSync(cli)) {
    throw new Error('gltf-transform não está instalado. Execute `npm install` na raiz do projeto e tente `npm run glb:compress` novamente.');
  }
  console.log(`\n$ gltf-transform ${args.join(' ')}`);
  const result = spawnSync(cli, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`gltf-transform failed with exit code ${result.status}.`);
}

function copyRequiredCodec(sourceDir, destinationDir, requiredFiles, codecLabel) {
  if (!fs.existsSync(sourceDir)) throw new Error(`${codecLabel} não encontrado em ${sourceDir}. Confirme a instalação da dependência three@0.160.0.`);
  fs.mkdirSync(destinationDir, { recursive: true });
  for (const file of requiredFiles) {
    const from = path.join(sourceDir, file);
    if (!fs.existsSync(from)) throw new Error(`Decoder ${file} não encontrado para ${codecLabel}.`);
    fs.copyFileSync(from, path.join(destinationDir, file));
  }
}

function compareStructure(before, after) {
  const checks = ['scenes', 'nodes', 'meshes', 'primitives'];
  for (const key of checks) {
    if (before[key] !== after[key]) throw new Error(`Structural regression: ${key} changed from ${before[key]} to ${after[key]}.`);
  }
  if (after.materials > before.materials) throw new Error('Compression unexpectedly increased material count.');
  if (after.textures > before.textures || after.images > before.images) throw new Error('Compression unexpectedly increased texture/image count.');
}

if (!fs.existsSync(source)) throw new Error(`Source GLB not found: ${source}`);
const baselinePath = path.join(root, 'docs/glb-baseline.txt');
if (!fs.existsSync(baselinePath)) {
  throw new Error('docs/glb-baseline.txt is required. Run `npm run glb:inspect` before compression.');
}
const baseline = inspectGLB(source);
// Fail-safe rollout: a failed new compression run must never leave an old optimized flag enabled.
const featureFile = path.join(root, 'feature-flags.json');
const featuresBeforeBuild = JSON.parse(fs.readFileSync(featureFile, 'utf8'));
featuresBeforeBuild.optimizedModelEnabled = false;
featuresBeforeBuild.optimizedModelVersion = null;
featuresBeforeBuild.updatedAt = new Date().toISOString().slice(0, 10);
fs.writeFileSync(featureFile, `${JSON.stringify(featuresBeforeBuild, null, 2)}\n`);
if (!fs.existsSync(cli)) throw new Error('gltf-transform CLI não está instalado. Execute `npm install` e depois `npm run glb:compress`. O baseline manual permanece salvo em docs/glb-baseline.txt.');
// Official glTF Transform inspection is added to the original baseline once the CLI is available.
const baselineOfficial = spawnSync(cli, ['inspect', source, '--format', 'md'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
if (baselineOfficial.status !== 0) throw new Error(`Official gltf-transform inspect failed: ${baselineOfficial.stderr || baselineOfficial.error || baselineOfficial.status}`);
const baselineCSV = spawnSync(cli, ['inspect', source, '--format', 'csv'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
if (baselineCSV.status !== 0) throw new Error(`Official gltf-transform CSV inspect failed: ${baselineCSV.stderr || baselineCSV.error || baselineCSV.status}`);
fs.writeFileSync(path.join(root, 'docs/glb-baseline-official.md'), baselineOfficial.stdout, 'utf8');
fs.writeFileSync(path.join(root, 'docs/glb-baseline.csv'), baselineCSV.stdout, 'utf8');
const officialBlock = `\n\nOFFICIAL GLTF-TRANSFORM INSPECT (captured before compression)\n===========================================================\n${baselineOfficial.stdout}\n`;
const baselineText = fs.readFileSync(baselinePath, 'utf8');
if (!baselineText.includes('OFFICIAL GLTF-TRANSFORM INSPECT (captured before compression)')) {
  fs.appendFileSync(baselinePath, officialBlock, 'utf8');
}
fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });

const step1 = path.join(build, 'car-step1.glb');
const step2 = path.join(build, 'car-step2.glb');
const draco = path.join(build, 'car-draco.glb');
const uastc = path.join(build, 'car-uastc.glb');

// 1. Deduplicate data and remove unused resources before geometry compression.
run(['dedup', source, step1]);
run(['prune', step1, step2]);

// 2. Compress geometry. The original remains untouched as the production fallback.
run(['draco', step2, draco, '--method', 'edgebreaker']);

if (baseline.textures > 0 || baseline.images > 0) {
  // 3. Texture compression is conditional: the current inspected GLB has no images.
  run([
    'uastc', draco, uastc,
    '--slots', '{normalTexture,occlusionTexture,metallicRoughnessTexture}',
    '--level', '4', '--rdo', '--zstd', '18'
  ]);
  run(['etc1s', uastc, output, '--quality', '255']);
} else {
  console.log('\nNo embedded images/textures detected in the baseline; KTX2/UASTC/ETC1S is skipped.');
  fs.copyFileSync(draco, output);
}

// Always provide local decoder assets when the resulting GLB declares those codecs.
const compressed = inspectGLB(output);
if (compressed.extensionsUsed.includes('KHR_draco_mesh_compression') || compressed.extensionsRequired.includes('KHR_draco_mesh_compression')) {
  copyRequiredCodec(
    path.join(root, 'node_modules/three/examples/jsm/libs/draco/gltf'),
    path.join(root, 'assets/draco'),
    ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js'],
    'Draco'
  );
}
if (compressed.extensionsUsed.includes('KHR_texture_basisu') || compressed.extensionsRequired.includes('KHR_texture_basisu')) {
  copyRequiredCodec(
    path.join(root, 'node_modules/three/examples/jsm/libs/basis'),
    path.join(root, 'assets/basis'),
    ['basis_transcoder.js', 'basis_transcoder.wasm'],
    'Basis Universal / KTX2'
  );
}

run(['validate', output]);
const csv = spawnSync(cli, ['inspect', output, '--format', 'csv'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
if (csv.status !== 0) throw new Error(`Could not create docs/glb-compressed.csv: ${csv.stderr || csv.error || csv.status}`);
fs.writeFileSync(path.join(root, 'docs/glb-compressed.csv'), csv.stdout, 'utf8');

compareStructure(baseline, compressed);
const ratio = compressed.bytes / baseline.bytes;
const saving = 100 * (1 - ratio);
fs.writeFileSync(path.join(root, 'docs/glb-compressed.txt'), [
  'SEVEN SPEED — COMPRESSED GLB REPORT',
  '===================================',
  `Source bytes: ${baseline.bytes}`,
  `Compressed bytes: ${compressed.bytes}`,
  `Saved: ${saving.toFixed(2)}%`,
  '',
  'BASELINE',
  formatReport(baseline),
  '',
  'COMPRESSED',
  formatReport(compressed)
].join('\n'), 'utf8');

const packageJSON = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const features = JSON.parse(fs.readFileSync(featureFile, 'utf8'));
features.optimizedModelEnabled = saving > 0;
features.optimizedModelFile = 'assets/seven-speed-car.opt.glb';
features.optimizedModelVersion = packageJSON.version;
features.updatedAt = new Date().toISOString().slice(0, 10);
fs.writeFileSync(featureFile, `${JSON.stringify(features, null, 2)}\n`);

if (saving <= 0) {
  console.warn('The optimized candidate is not smaller than the original. Original remains active; feature flag disabled.');
} else {
  console.log(`\nOptimized GLB ready: ${(compressed.bytes / 1_000_000).toFixed(2)} MB (${saving.toFixed(1)}% smaller).`);
  console.log('Original GLB retained. Use ?glb=original to force the fallback; default rollout uses the optimized model.');
}
console.log(`Compression report: ${path.join(root, 'docs/glb-compressed.txt')}`);
console.log(`CSV inspection: ${path.join(root, 'docs/glb-compressed.csv')}`);
