/* Rebuilds assets/avesta/av3d.js from scripts/3d-scene.src.js.
 *
 * three is not a dependency of this project and is not installed here: the
 * shipped file is the tree-shaken output, committed because Hostinger deploys
 * straight from git and cannot run a build. To change the scene, edit the .src
 * file and run:
 *
 *   npm i three@0.187.0 --no-save && node scripts/build-3d.mjs
 *
 * Sizes, measured: the whole library is 2084KB raw / 411KB gzipped. Tree-shaken
 * to what this scene actually uses it is 535KB / 134KB gzipped. That is still a
 * real cost on a Zambian mobile connection, which is why app.js loads it only
 * when the canvas scrolls into view and never when the visitor has asked to
 * save data or to reduce motion.
 */
import { execFileSync } from 'node:child_process';
import { statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const SRC = 'scripts/3d-scene.src.js';
const OUT = 'assets/avesta/av3d.js';

if (!existsSync('node_modules/three')) {
  console.error('three is not installed. Run: npm i three@0.187.0 --no-save');
  process.exit(1);
}
execFileSync('npx', ['--yes', 'esbuild', SRC, '--bundle', '--format=esm', '--minify',
  '--target=es2019', `--outfile=${OUT}`, '--legal-comments=none'], { stdio: 'inherit' });

const raw = statSync(OUT).size;
const gz = gzipSync(readFileSync(OUT)).length;
console.log(`${OUT}: ${(raw / 1024).toFixed(0)}KB raw, ${(gz / 1024).toFixed(0)}KB gzipped`);
if (gz > 160 * 1024) {
  console.error(`That is larger than the 160KB gzipped budget this scene is allowed.`);
  process.exit(1);
}
