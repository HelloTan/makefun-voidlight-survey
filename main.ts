// Voidlight Survey's hand-in program: it copies game/ and screenshots/ from
// this repository to /output (MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from the kit's vendored library.
// Node 22, standard library only. Run it as:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The competition's own caps: the dossier text holds 163,840 UTF-8 bytes; the
// screenshots are at most 4 files of at most 256 KiB; game/ is at most 993
// files and directories and 48 MiB in all, every path at most 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const gameFiles = countFiles(join(out, 'game'));
  console.log(`dossier.json written to ${out} (${dossier.length.toLocaleString('en-US')} bytes, ${gameFiles} game files)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/** Count the plain files under a directory, at any depth. */
function countFiles(dir: string): number {
  let count = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) stack.push(join(current, entry.name));
      else if (entry.isFile()) count += 1;
    }
  }
  return count;
}

/** Every cap this entry breaks, one line each, for the refusal report. */
function findRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  let entries = 0;
  let bytes = 0;
  let indexBytes: number | null = null;
  const walk = (path: string, rel: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(childRel) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`game/${childRel}: path is ${n(Buffer.byteLength(childRel))} bytes (max ${n(caps.game_path_max_bytes ?? 1000)})`);
      }
      if (entry.isDirectory()) walk(child, childRel);
      else if (entry.isFile()) {
        const size = lstatSync(child).size;
        bytes += size;
        if (childRel === 'index.html') indexBytes = size;
      } else {
        found.push(`game/${childRel}: not a plain file or directory`);
      }
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('game/ cannot be read');
  }
  if (entries > (caps.game_max_files ?? 993)) found.push(`game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
  if (bytes > (caps.game_max_bytes ?? 50331648)) found.push(`game/ files total ${n(bytes)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
  if (indexBytes === null) found.push('game/index.html is missing');
  else if (indexBytes > 1048576) found.push(`game/index.html is ${n(indexBytes)} bytes (max 1,048,576)`);

  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('screenshots/ cannot be read');
  }
  if (shots.length === 0) found.push('screenshots/ holds no image');
  if (shots.length > maxShots) found.push(`screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > maxShotBytes) found.push(`screenshots/${name} is ${n(size)} bytes (max ${n(maxShotBytes)})`);
    const head = readFileSync(path).subarray(0, 8);
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return found;
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = findRefusals(dir, caps);
  } catch {
    // The report below still names buildDossier's own refusal.
  }
  const lines = ['main.ts: no dossier.json written: buildDossier refuses this entry:'];
  for (const line of found) lines.push(`  ${line}`);
  lines.push(`(buildDossier stopped at the first it met: ${err.message})`);
  return lines.join('\n');
}
