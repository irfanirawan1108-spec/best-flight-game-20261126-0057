// main.ts — the entry program (Node 22). It hands the game in: it copies
// game/ and screenshots/ from this repository into the output directory and
// writes /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cp, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

await mkdir(path.join(outDir, 'game'), { recursive: true });
await mkdir(path.join(outDir, 'screenshots'), { recursive: true });
await cp(path.join(repoRoot, 'game'), path.join(outDir, 'game'), { recursive: true });
await cp(path.join(repoRoot, 'screenshots'), path.join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, caps);
await writeFile(path.join(outDir, 'dossier.json'), dossier);
console.log(`wrote ${path.join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
