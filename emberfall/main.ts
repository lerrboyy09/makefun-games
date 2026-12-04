// EMBERFALL — Last Light on Pinehollow Isle. Hand-in program (Node 22, stdlib only).
//
// What it does: copies this repository's game/ and screenshots/ into the
// output directory and writes /output/dossier.json with the make.fun
// library (vendor/makefun-game.ts, the kit's copy, unchanged). The grader
// runs this program twice and both runs must write identical bytes.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// If the dossier library refuses the entry (a cap or a rule), this program
// prints every refusal it can find on its own walk of the tree, then the
// library's own message, and exits non-zero. A local run is where you read
// that report; the grader keeps a run's output from you.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

// The repository root is the directory holding this file; the output goes
// to /output in the grader, or to MAKEFUN_OUTPUT_DIR when set locally.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces (reference/gate.json). Only text_max_bytes
// shapes the dossier's bytes; the rest refuse an entry the scorer would
// refuse anyway, so this program checks them up front and reports them.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  console.log('EMBERFALL handed in: game/, screenshots/ and dossier.json written to ' + outputDir);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(outputDir, caps, err));
  process.exitCode = 1;
}

// ---------------------------------------------------------------------------
// Refusal report: my own walk of the handed-in tree, in the same order the
// library walks it, so every broken cap or rule shows up at once instead of
// one at a time. It reads directory listings and each screenshot's first
// 8 bytes only; the library's own message follows at the end.
// ---------------------------------------------------------------------------

type WalkNote = string;

function isDir(path: string): boolean {
  try { return lstatSync(path).isDirectory(); } catch { return false; }
}

function readDir(path: string, label: string, notes: WalkNote[]) {
  try { return readdirSync(path, { withFileTypes: true }); }
  catch { notes.push(`dossier: ${label} cannot be read`); return []; }
}

function fmt(n: number): string { return n.toLocaleString('en-US'); }

function checkGameTree(dir: string, notes: WalkNote[]): void {
  const root = join(dir, 'game');
  if (!isDir(root)) {
    notes.push('dossier: game/ is missing or not a directory (static files, index.html at its root)');
    return;
  }
  const files: { path: string; bytes: number }[] = [];
  const dirs: string[] = [];
  const overlong: WalkNote[] = [];
  const perTop = new Map<string, number>();
  let entries = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const here = rel === '' ? root : join(root, rel);
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const e of readDir(here, shown, notes)) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
        overlong.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes ?? 1000)})`);
      }
      entries++;
      const top = path.split('/')[0]!;
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) { dirs.push(path); stack.push(path); }
      else if (st.isFile()) files.push({ path, bytes: st.size });
      else notes.push(`dossier: game/${path} is a link or special file (game/ holds plain files and directories only)`);
      if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
    }
  }
  notes.push(...overlong.slice(0, 5));
  if (overlong.length > 5) notes.push(`dossier cap: ... and ${fmt(overlong.length - 5)} more paths under game/ over ${fmt(caps.game_path_max_bytes ?? 1000)} bytes`);
  if (entries > (caps.game_max_files ?? 993)) {
    const most = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${fmt(count)})`);
    notes.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files ?? 993)})${most.length ? `; the most in ${most.join(', ')}` : ''}`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > (caps.game_max_bytes ?? 50331648)) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`);
    notes.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes ?? 50331648)}); the largest: ${largest.join(', ')}`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (dirs.includes('index.html')) notes.push('dossier: game/index.html is a directory, not the page');
  else if (index === undefined) notes.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (index.bytes > INDEX_HTML_MAX_BYTES) notes.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
}

function checkScreenshots(dir: string, notes: WalkNote[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    notes.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const shots = readDir(shotsDir, 'screenshots/', notes)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) notes.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) notes.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      notes.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxBytes) notes.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      notes.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
}

function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  let found: WalkNote[] = [];
  try {
    checkGameTree(dir, found);
    checkScreenshots(dir, found);
  } catch {
    // A file that went away mid-walk: the library's own words below still
    // name what it refused.
  }
  void caps;
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
