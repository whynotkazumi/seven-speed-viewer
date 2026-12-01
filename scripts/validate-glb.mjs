import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'node_modules/.bin', process.platform === 'win32' ? 'gltf-transform.cmd' : 'gltf-transform');
if (!fs.existsSync(cli)) throw new Error('gltf-transform CLI ausente. Execute `npm install` primeiro.');
const files = ['assets/seven-speed-car.glb', 'assets/seven-speed-car.opt.glb'].filter((file) => fs.existsSync(path.join(root, file)));
for (const file of files) {
  console.log(`\nValidating ${file}`);
  const result = spawnSync(cli, ['validate', file], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
  if (file.endsWith('.opt.glb')) {
    const report = spawnSync(cli, ['inspect', file, '--format', 'csv'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
    if (report.error) throw report.error;
    if (report.status !== 0) throw new Error(`Could not inspect ${file}: ${report.stderr || report.status}`);
    fs.writeFileSync(path.join(root, 'docs/glb-compressed.csv'), report.stdout, 'utf8');
  }
}
console.log('\nGLB validation complete.');
