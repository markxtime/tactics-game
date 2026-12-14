// main.ts — hands Ashen Banner in to make.fun.
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR locally) and
// writes dossier.json with the kit's buildDossier, unchanged.
// Deterministic: sorted traversal, no timestamps, same bytes twice.

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(fromDir: string, toDir: string): number {
  let copied = 0;
  mkdirSync(toDir, { recursive: true });
  const names = readdirSync(fromDir).sort();
  for (const name of names) {
    const from = join(fromDir, name);
    const to = join(toDir, name);
    if (statSync(from).isDirectory()) {
      copied += copyTree(from, to);
    } else {
      copyFileSync(from, to);
      copied++;
    }
  }
  return copied;
}

for (const part of ['game', 'screenshots']) {
  const source = join(repoRoot, part);
  if (!existsSync(source)) {
    throw new Error(`missing ${part}/ beside main.ts`);
  }
  const count = copyTree(source, join(outputDir, part));
  console.log(`${part}/: ${count} files copied`);
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json: ${dossier.length} bytes written to ${outputDir}`);
