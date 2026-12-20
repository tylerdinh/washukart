/**
 * @fileoverview Stamps a built site's local scripts, styles and data with the
 * deploy's version, so a browser never mixes a new page with old cached files.
 *
 * Usage: node scripts/stamp.js <site dir> <version>
 */

import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [dir, version] = process.argv.slice(2);
if (!dir || !version) {
  console.error('Usage: node scripts/stamp.js <site dir> <version>');
  process.exit(1);
}
const v = `?v=${encodeURIComponent(version)}`;
// three.module.min.js loads three.core.js itself, without a version, so its
// preload must keep the plain URL to match.
const KEEP = new Set(['src/vendor/three.core.js']);

const page = join(dir, 'index.html');
const html = readFileSync(page, 'utf8').replace(/(["'])(\.\/)?(src\/[\w./-]+\.(?:js|css|json))\1/g,
    (all, q, dot, path) => (KEEP.has(path) ? all : `${q}${dot || ''}${path}${v}${q}`));
writeFileSync(page, html);

for (const name of readdirSync(join(dir, 'src'))) {
  if (!name.endsWith('.js')) continue;
  const file = join(dir, 'src', name);
  const js = readFileSync(file, 'utf8')
      .replace(/(from\s+')(\.\/[\w.-]+\.js)'/g, `$1$2${v}'`)
      .replace(/fetch\('(src\/[\w.-]+\.json)'/g, `fetch('$1${v}'`);
  writeFileSync(file, js);
}
console.log(`Stamped ${dir} with ${v}`);
