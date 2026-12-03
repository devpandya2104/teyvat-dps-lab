// Cache busting for static hosting (GitHub Pages caches files for ~10 minutes).
// Writes an import map into index.html that pins every js/ module to a content
// hash, so a visitor never mixes an old module with a new one after a deploy.
// Run before each commit:  node tools/stamp.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 8);

const mods = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js')).sort();
const imports = Object.fromEntries(mods.map((f) => [`./js/${f}`, `./js/${f}?v=${hash('js/' + f)}`]));
const map = `<script type="importmap" id="stamp">${JSON.stringify({ imports })}</script>`;

const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/\s*<script type="importmap" id="stamp">.*?<\/script>/s, '');
html = html.replace(/(<link rel="stylesheet" href="css\/app\.css)(\?v=\w+)?(">)/, `$1?v=${hash('css/app.css')}$3`);
html = html.replace(/(<script type="module" src=")js\/app\.js(\?v=\w+)?(")/, `$1${imports['./js/app.js']}$3`.replace('"./', '"'));
html = html.replace('<link rel="stylesheet" href="css/app.css', `${map}\n  <link rel="stylesheet" href="css/app.css`);
fs.writeFileSync(file, html);
console.log(`stamped ${mods.length} modules + css`);
