// AURORA GP — Solstice Circuit: the build program for this make.fun entry.
//
// What it does, in order:
//   1. Copies this directory's game/ folder (the whole playable game: index.html plus its ES
//      modules, no build step, no network) into the output directory.
//   2. Copies screenshots/ (four JPEG stills of the game itself) beside it.
//   3. Writes dossier.json with the vendored make.fun library's buildDossier, under the same
//      caps the scorer enforces, so a local run refuses exactly what the scorer would refuse.
//
// The output directory is MAKEFUN_OUTPUT_DIR when set (local runs) and /output otherwise
// (the grader's container). The program is deterministic: it reads no clock, rolls no dice,
// spawns no subprocess and opens no socket, so two runs write byte-identical dossiers.
//
// Run it locally with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game locally with:  node serve.ts   then open the printed address.

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const entryDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so this program fails loudly on anything the scorer would refuse:
// dossier text 160 KiB, at most 4 screenshots of at most 256 KiB each, at most 993 entries and
// 48 MiB under game/, and no game/ path longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryIntoOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(entryDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(entryDir, 'screenshots'))) {
    cpSync(join(entryDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  }
}

/** Every cap or shape problem this entry has, one plain line each; empty when the entry is clean. */
function entryProblems(): string[] {
  const problems: string[] = [];
  const gameDir = join(outputDir, 'game');
  const shotsDir = join(outputDir, 'screenshots');

  // game/: walk the tree once, counting entries and bytes the way the dossier counts them.
  let entries = 0;
  let totalBytes = 0;
  let indexBytes = -1;
  const walk = (rel: string): void => {
    for (const item of readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true })) {
      const path = rel === '' ? item.name : `${rel}/${item.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
        problems.push(`game/${path}: path is ${Buffer.byteLength(path)} bytes (max ${caps.game_path_max_bytes})`);
      }
      const stat = lstatSync(join(gameDir, path));
      if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) {
        totalBytes += stat.size;
        if (path === 'index.html') indexBytes = stat.size;
      } else {
        problems.push(`game/${path}: not a plain file or directory`);
      }
    }
  };
  if (!existsSync(gameDir)) problems.push('game/: missing');
  else walk('');
  if (entries > (caps.game_max_files ?? 993)) problems.push(`game/: ${entries} entries (max ${caps.game_max_files})`);
  if (totalBytes > (caps.game_max_bytes ?? 50331648)) problems.push(`game/: ${totalBytes} bytes of files (max ${caps.game_max_bytes})`);
  if (indexBytes < 0) problems.push('game/index.html: missing');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html: ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);

  // screenshots/: plain image files only, each a real PNG or JPEG by its first bytes.
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/: missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((item) => item.isFile() && !item.name.startsWith('.'))
      .map((item) => item.name)
      .sort();
    if (shots.length === 0) problems.push('screenshots/: holds no image');
    if (shots.length > maxShots) problems.push(`screenshots/: ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: name must be letters, digits and . _ -, 1 to 128 characters`);
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > maxShotBytes) problems.push(`screenshots/${name}: ${size} bytes (max ${maxShotBytes})`);
      const head = Buffer.alloc(8);
      const fd = openSync(join(shotsDir, name), 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name}: neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

copyEntryIntoOutput();
try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list everything wrong so one local run shows it all.
  const problems = entryProblems();
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
}
