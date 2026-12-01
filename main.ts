// main.ts — the entrypoint. Copies game/ and screenshots/ from beside this
// file into the output directory, then writes the dossier buildDossier makes
// from them. Node 22, standard library only; no build step, no network.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// On a DossierError it prints every refusal it can find by walking the game
// tree and the screenshots itself against the same caps, and exits 1.
// Anything else is rethrown.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const REPO_DIR = resolve(dirname(fileURLToPath(import.meta.url)));
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const INDEX_HTML_MAX_BYTES = 1024 * 1024;

// Every refusal the caps find in the output tree, as one line each.
function findRefusals(outDir: string): string[] {
  const refusals: string[] = [];
  const gameDir = join(outDir, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    refusals.push('game/: no such directory: a game is a directory of static files, its index.html at its root');
  } else {
    let entries = 0;
    let totalBytes = 0;
    const stack: string[] = [''];
    let indexFound = false;
    while (stack.length > 0) {
      const rel = stack.pop() as string;
      const dir = rel === '' ? gameDir : join(gameDir, rel);
      let names: string[];
      try {
        names = readdirSync(dir);
      } catch (err) {
        refusals.push('game/' + (rel === '' ? '' : rel + '/') + ': cannot be read (' + (err as Error).message + ')');
        continue;
      }
      for (const name of names) {
        const path = rel === '' ? name : rel + '/' + name;
        const pathBytes = Buffer.byteLength(path, 'utf8');
        if (pathBytes > CAPS.game_path_max_bytes) {
          refusals.push('game/' + path + ': a path of ' + pathBytes + ' bytes, over the ' + CAPS.game_path_max_bytes + ' allowed (game_path_max_bytes)');
        }
        entries++;
        if (entries > CAPS.game_max_files) {
          refusals.push('game/: holds more than the ' + CAPS.game_max_files + ' files and directories allowed (game_max_files)');
        }
        const full = join(gameDir, path);
        const st = lstatSync(full);
        if (st.isDirectory()) {
          stack.push(path);
        } else if (st.isFile()) {
          totalBytes += st.size;
          if (totalBytes > CAPS.game_max_bytes) {
            refusals.push('game/: its files come to more than the ' + CAPS.game_max_bytes + ' bytes allowed (game_max_bytes)');
          }
          if (path === 'index.html') {
            indexFound = true;
            if (st.size > INDEX_HTML_MAX_BYTES) {
              refusals.push('game/index.html: ' + st.size + ' bytes, over the ' + INDEX_HTML_MAX_BYTES + ' a page may be');
            }
          }
        } else {
          refusals.push('game/' + path + ': a symbolic link or special file (game/ holds plain files and directories only)');
        }
      }
    }
    if (!indexFound) {
      refusals.push('game/index.html: no such file: a game is a directory of static files, its index.html at its root');
    }
  }

  const shotsDir = join(outDir, 'screenshots');
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    refusals.push('screenshots/: no such directory');
  } else {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (names.length === 0) {
      refusals.push('screenshots/: holds no image');
    }
    if (names.length > CAPS.screenshots.max) {
      refusals.push('screenshots/: holds ' + names.length + ' images, over the ' + CAPS.screenshots.max + ' allowed (screenshots.max)');
    }
    for (const name of names) {
      const full = join(shotsDir, name);
      const st = statSync(full);
      if (!st.isFile()) {
        refusals.push('screenshots/' + name + ': not a regular file');
        continue;
      }
      if (st.size > CAPS.screenshots.max_bytes) {
        refusals.push('screenshots/' + name + ': ' + st.size + ' bytes, over the ' + CAPS.screenshots.max_bytes + ' allowed (screenshots.max_bytes)');
      }
      const head = readFileSync(full).subarray(0, 8);
      const isPng = head.length >= 8 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a;
      const isJpeg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        refusals.push('screenshots/' + name + ': neither a PNG nor a JPEG image');
      }
    }
  }
  return refusals;
}

// Clear only the entries inside the output directory, never the directory
// itself. In the grader OUT_DIR is /output, a root-owned mount point the
// program cannot remove, rename, recreate or chmod (EACCES/EPERM, exit 1).
// It starts empty, so clearing means removing only the entries inside it.
function clearOutDir(outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

// Make every file under the output directory mode 0644 and every directory
// mode 0755, so the grader (which reads the output as another user) can
// read and enter everything. The directory itself is never chmodded: in
// the grader it is the root-owned /output mount point.
function makeWorldReadable(dir: string): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isDirectory()) {
      chmodSync(full, 0o755);
      makeWorldReadable(full);
    } else if (st.isFile()) {
      chmodSync(full, 0o644);
    }
  }
}

function main(): void {
  clearOutDir(OUT_DIR);
  cpSync(join(REPO_DIR, 'game'), join(OUT_DIR, 'game'), { recursive: true });
  cpSync(join(REPO_DIR, 'screenshots'), join(OUT_DIR, 'screenshots'), { recursive: true });
  makeWorldReadable(OUT_DIR);
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(OUT_DIR, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('dossier refused: ' + err.message);
      const refusals = findRefusals(OUT_DIR);
      for (const line of refusals) console.error('  ' + line);
      if (refusals.length === 0) console.error('  (no further refusal found by the walk)');
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);
  // writeFileSync honours the umask, which need not be 022: make the
  // dossier explicitly world-readable, as the grader requires (0644).
  chmodSync(join(OUT_DIR, 'dossier.json'), 0o644);
}

main();
