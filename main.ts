// TUMBLEWORKS — make.fun entrypoint.
//
// Copies game/ and screenshots/ into the output directory, then writes
// dossier.json exactly as the kit's buildDossier produces it, so the
// dossier the scorer rebuilds matches byte for byte.
//
// Run with Node 22 (type stripping, no flags, no build, no install):
//   node main.ts
// The output directory is $MAKEFUN_OUTPUT_DIR, or /output when unset.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Start from a clean output directory so the result is deterministic:
// no stale files from an earlier run can leak into the dossier.
// Clear only the entries INSIDE the directory, never the directory
// itself: in the grader /output is a mount point this program may not
// remove, rename or chmod, so rmSync(outDir) fails there with EACCES
// and the run exits 1. The directory starts empty in the grader, so
// this loop is a no-op there.
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(outDir)) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}

// The playable game (static files, loaded offline) and its screenshots.
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// The dossier: canonical JSON bytes from the kit's own library, with the
// bounty gate's caps (text_max_bytes, screenshots, game_max_files,
// game_max_bytes). buildDossier refuses anything over a cap, so this
// fails exactly where the scorer would.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log('wrote ' + join(outDir, 'dossier.json') + ' (' + dossier.length + ' bytes)');
