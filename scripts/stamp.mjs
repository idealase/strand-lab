// Content-hash every stylesheet and module that index.html loads, so a browser always
// gets one consistent set of files after a deploy. GitHub Pages lets browsers cache
// files for 10 minutes; without this, a cached old app.js could run against new HTML.
//
//   node scripts/stamp.mjs          rewrite index.html with current hashes
//   node scripts/stamp.mjs --check  exit 1 if index.html is out of date (used in CI)
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const hash = async (p) => createHash('sha256').update(await readFile(p)).digest('hex').slice(0, 10);
async function modules(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await modules(p));
    else if (p.endsWith('.js')) out.push(p);
  }
  return out.sort();
}

const html = await readFile('index.html', 'utf8');
let next = html;
for (const css of ['css/tokens.css', 'css/app.css']) {
  next = next.replace(new RegExp(`href="${css}(\\?v=[0-9a-f]+)?"`), `href="${css}?v=${await hash(css)}"`);
}
next = next.replace(/src="js\/app\.js(\?v=[0-9a-f]+)?"/, `src="js/app.js?v=${await hash('js/app.js')}"`);

// Modules imported by app.js resolve without the query string, so an import map
// sends each one to its hashed URL.
const map = {};
for (const m of await modules('js')) if (m !== 'js/app.js') map[`./${m}`] = `./${m}?v=${await hash(m)}`;
const block = `<script type="importmap">\n${JSON.stringify({ imports: map }, null, 2)}\n</script>`;
next = next.replace(/<script type="importmap">[\s\S]*?<\/script>/, block);
if (!next.includes('<script type="importmap">')) next = next.replace('<link rel="stylesheet" href="css/tokens.css', `${block}\n<link rel="stylesheet" href="css/tokens.css`);

if (process.argv.includes('--check')) {
  if (next !== html) { console.error('index.html asset hashes are out of date. Run: npm run stamp'); process.exit(1); }
  console.log('Asset hashes are current.');
} else if (next !== html) {
  await writeFile('index.html', next);
  console.log('index.html stamped.');
} else console.log('index.html already current.');
