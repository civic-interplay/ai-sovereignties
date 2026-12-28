// MapLibre runs part of its work in a separate file that bundlers cannot find by
// themselves. Copy it from the installed package so the versions always match.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const to = join(root, 'public', 'maplibre');
mkdirSync(to, { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  copyFileSync(join(root, 'node_modules', 'maplibre-gl', 'dist', f), join(to, f));
}
