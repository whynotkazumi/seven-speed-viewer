import fs from 'node:fs';
const next = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(next || '')) throw new Error('Uso: npm run release -- 1.9.1');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = next;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
const replacements = [
  ['index.html', (s) => s.replace(/(<meta name="build-version" content=")[^"]+/, `$1${next}`).replace(/([?&]v=)\d+\.\d+\.\d+/g, `$1${next}`)],
  ['changelog.html', (s) => s.replace(/(<meta name="build-version" content=")[^"]+/, `$1${next}`).replace(/([?&]v=)\d+\.\d+\.\d+/g, `$1${next}`)],
  ['src/main.js', (s) => s.replace(/const APP_VERSION = '[^']+';/, `const APP_VERSION = '${next}';`)],
  ['sw.js', (s) => s.replace(/seven-speed-shell-v\d+\.\d+\.\d+/, `seven-speed-shell-v${next}`)]
];
for (const [file, transform] of replacements) fs.writeFileSync(file, transform(fs.readFileSync(file, 'utf8')));
console.log(`Versão técnica atualizada para ${next}. Atualize os dois changelogs com as notas da release.`);
console.log(`Commit sugerido: release: ${next} — Seven Speed viewer`);
