// NEON VOID — the hand-in program (Node 22, standard library only).
// The game is the game/ folder beside this file: plain static files a
// desktop browser loads offline. This program copies game/ and
// screenshots/ into /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Run it locally with MAKEFUN_OUTPUT_DIR set:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it twice with cwd=/ and no network; both runs must
// write the same bytes, so every path below is anchored to this file,
// never to the working directory.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

// The repository root is the directory holding this file. The grader
// invokes main.ts from / with the repo mounted read-only at /bot, so a
// relative path would point at the wrong place entirely.
const repoDir = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: 160 KiB of dossier text, at most 4
// screenshots of 256 KiB each, game/ at most 993 entries / 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Copy a directory tree, refusing anything that is not a plain file or
// directory: the scorer rejects symlinks and special files in game/.
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else if (entry.isFile()) cpSync(source, target);
    else fail(`${source} is not a plain file or directory`);
  }
}

const gameDir = join(repoDir, 'game');
const shotsDir = join(repoDir, 'screenshots');
if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) fail('game/ is missing');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) fail('screenshots/ is missing');

mkdirSync(out, { recursive: true });
copyTree(gameDir, join(out, 'game'));
copyTree(shotsDir, join(out, 'screenshots'));

// A quick local pre-check, so a refusal is readable before buildDossier
// stops at its first one: index size, screenshot count and sizes.
const indexBytes = lstatSync(join(out, 'game', 'index.html')).size;
if (indexBytes > INDEX_HTML_MAX_BYTES) fail(`game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.')).sort();
if (shots.length === 0 || shots.length > DOSSIER_MAX_IMAGES) {
  fail(`screenshots/ holds ${shots.length} images (need 1 to ${DOSSIER_MAX_IMAGES})`);
}
for (const name of shots) {
  const bytes = lstatSync(join(out, 'screenshots', name)).size;
  if (bytes > DOSSIER_MAX_BYTES) fail(`screenshots/${name} is ${bytes} bytes (max ${DOSSIER_MAX_BYTES})`);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error('main.ts: game/ holds the static game, screenshots/ holds 3-4 PNG or JPEG renders,');
    console.error('main.ts: and the caps above are the ones the scorer enforces — fix the named file and rerun.');
    process.exit(1);
  }
  throw err;
}

console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${shots.length} screenshots)`);
