// Payload budget: shipped HTML + JS + CSS (excluding fonts and images) must stay under the limit.
import { readdir, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';

const LIMIT_KB = Number(process.env.BUDGET_KB || 250);
const SITE_DIRS = ['index.html', 'css', 'js'];
let total = 0; const rows = [];
async function walk(p) {
  const s = await stat(p).catch(() => null); if (!s) return;
  if (s.isDirectory()) { for (const f of await readdir(p)) await walk(join(p, f)); return; }
  if (['.js', '.mjs', '.css', '.html'].includes(extname(p))) { total += s.size; rows.push([p, s.size]); }
}
for (const d of SITE_DIRS) await walk(d);
rows.sort((a, b) => b[1] - a[1]).forEach(([p, s]) => console.log(`${(s / 1024).toFixed(1).padStart(7)} KB  ${p}`));
const kb = total / 1024;
console.log(`\nTotal ${kb.toFixed(1)} KB / budget ${LIMIT_KB} KB`);
if (kb > LIMIT_KB) { console.error('Over budget'); process.exit(1); }
