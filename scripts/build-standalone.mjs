import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const assetsDir = path.join(distDir, 'assets');

const indexPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error('dist/index.html not found. Run `vite build` first.');
}

const cssFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.css'));
const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
if (cssFiles.length !== 1 || jsFiles.length !== 1) {
  throw new Error(`Expected 1 CSS and 1 JS bundle in dist/assets, found CSS=${cssFiles} JS=${jsFiles}`);
}

let html = fs.readFileSync(indexPath, 'utf8');
const css = fs.readFileSync(path.join(assetsDir, cssFiles[0]), 'utf8');
const js = fs.readFileSync(path.join(assetsDir, jsFiles[0]), 'utf8');

// Inline CSS inside <head>
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`);

// Remove <script src=...> from <head> and inject IIFE bundle right before </body>
// so the full DOM is parsed before Three.js initializes.
html = html.replace(/\s*<script[^>]*src="[^"]+"[^>]*><\/script>/g, '');
if (!html.includes('</body>')) {
  throw new Error('Missing </body> tag in dist/index.html');
}
html = html.replace('</body>', () => `<script>\n${js}\n</script>\n  </body>`);

const outPath = path.join(distDir, 'hemu_village_3d.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built standalone HTML: ${outPath} (${fs.statSync(outPath).size} bytes)`);

// Also publish to docs/hemu.html so GitHub Pages dual-scene portal stays in sync on every push
const docsDir = path.join(rootDir, 'docs');
fs.mkdirSync(docsDir, { recursive: true });
const docsHemuPath = path.join(docsDir, 'hemu.html');
fs.writeFileSync(docsHemuPath, html, 'utf8');
fs.writeFileSync(path.join(docsDir, '.nojekyll'), '', 'utf8');
console.log(`Updated GitHub Pages Hemu scene: ${docsHemuPath} (${fs.statSync(docsHemuPath).size} bytes)`);

const mirrorPath = process.env.HEMU_ARTIFACT_HTML;
if (mirrorPath) {
  fs.mkdirSync(path.dirname(mirrorPath), { recursive: true });
  fs.writeFileSync(mirrorPath, html, 'utf8');
  console.log(`Mirrored standalone HTML: ${mirrorPath} (${fs.statSync(mirrorPath).size} bytes)`);
}
