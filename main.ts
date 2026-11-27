// main.ts — the hand-in program for Cloudpost Courier.
//
// make.fun's grader runs this file twice on Node 22, in a container with
// no network: the repository arrives read-only at /bot and a writable
// /output waits. The program's whole job is to hand the game in — copy
// game/ and screenshots/ across, then write /output/dossier.json with
// buildDossier from the vendored make.fun library, so the sealed scorer
// can rebuild the same dossier from the same files and compare the two
// byte for byte. It must therefore be deterministic: same repository
// in, same bytes out, every run.
//
// Run it yourself the same way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The caps are the scorer's own (the kit's reference/gate.json): they do
// not shape the game, they refuse an entry the scorer would refuse —
// more than 4 screenshots or one over 256 KiB, more than 993 files or
// 48 MiB under game/, a path under game/ over 1000 bytes.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
