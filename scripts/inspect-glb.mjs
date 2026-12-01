import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { inspectGLB, formatReport } from './glb-metadata.mjs';

const input = process.argv[2] || 'assets/seven-speed-car.glb';
const output = process.argv[3] || 'docs/glb-baseline.txt';
const report = formatReport(inspectGLB(input));
let official = '';
const cli = process.platform === 'win32' ? 'node_modules/.bin/gltf-transform.cmd' : 'node_modules/.bin/gltf-transform';
if (fs.existsSync(cli)) {
  const result = spawnSync(cli, ['inspect', input, '--format', 'md'], { encoding: 'utf8', shell: process.platform === 'win32' });
  const csv = spawnSync(cli, ['inspect', input, '--format', 'csv'], { encoding: 'utf8', shell: process.platform === 'win32' });
  if (result.error) throw result.error;
  if (csv.error) throw csv.error;
  if (result.status !== 0 || csv.status !== 0) throw new Error(`gltf-transform inspect failed: ${result.stderr || csv.stderr || result.status || csv.status}`);
  fs.writeFileSync('docs/glb-baseline-official.md', result.stdout, 'utf8');
  fs.writeFileSync('docs/glb-baseline.csv', csv.stdout, 'utf8');
  official = `\n\nOFFICIAL GLTF-TRANSFORM INSPECT\n================================\n${result.stdout}\nCSV: docs/glb-baseline.csv`;
} else {
  console.warn('gltf-transform CLI not installed. Wrote independent GLB structural inventory; install devDependencies to add official CLI output.');
}
fs.mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
fs.writeFileSync(output, `${report}${official}`, 'utf8');
console.log(`GLB inspection saved to ${output}`);
