import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distSkiDir = path.join(rootDir, 'dist-ski');
const assetsDir = path.join(distSkiDir, 'assets');

const htmlPath = path.join(distSkiDir, 'ski.html');
if (!fs.existsSync(htmlPath)) {
  throw new Error('dist-ski/ski.html not found. Run `vite build --config vite.ski.config.ts` first.');
}

const cssFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.css'));
const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
if (cssFiles.length !== 1 || jsFiles.length !== 1) {
  throw new Error(`Expected 1 CSS and 1 JS in dist-ski/assets, found CSS=${cssFiles} JS=${jsFiles}`);
}

let html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(path.join(assetsDir, cssFiles[0]), 'utf8');
const js = fs.readFileSync(path.join(assetsDir, jsFiles[0]), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`);
html = html.replace(/\s*<script[^>]*src="[^"]+"[^>]*><\/script>/g, '');
html = html.replace('</body>', () => `<script>\n${js}\n</script>\n  </body>`);

fs.mkdirSync(path.join(rootDir, 'dist'), { recursive: true });
const outPath = path.join(rootDir, 'dist', 'hemu_ski_game.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built standalone ski game HTML: ${outPath} (${fs.statSync(outPath).size} bytes)`);

const docsDir = path.join(rootDir, 'docs');
fs.mkdirSync(docsDir, { recursive: true });
const docsSkiPath = path.join(docsDir, 'ski.html');
fs.writeFileSync(docsSkiPath, html, 'utf8');
console.log(`Updated GitHub Pages ski scene: ${docsSkiPath} (${fs.statSync(docsSkiPath).size} bytes)`);

const mirrorPath = process.env.HEMU_SKI_ARTIFACT_HTML;
if (mirrorPath) {
  fs.mkdirSync(path.dirname(mirrorPath), { recursive: true });
  fs.writeFileSync(mirrorPath, html, 'utf8');
  console.log(`Mirrored standalone ski HTML: ${mirrorPath} (${fs.statSync(mirrorPath).size} bytes)`);
}
