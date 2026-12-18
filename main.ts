// Emberfall — Duel of the Ashen Court: entry program (Node 22, stdlib only).
// The game itself is the static site under game/ (index.html plus ES modules,
// no build step, no network). This program hands it in: it copies game/ and
// screenshots/ beside this file into the output directory and writes
// dossier.json there with the vendored make.fun library, exactly the summary
// the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for the
// output directory:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly before handing anything in if the entry shape is wrong: the
// grader only ever sees /output, so a missing game page or a screenshot set
// outside the 3-4 image rule would otherwise surface as a silent invalid.
function assertEntryShape(root: string): void {
  const problems: string[] = [];
  if (!existsSync(join(root, 'game', 'index.html'))) problems.push('game/index.html is missing');
  for (const mod of ['main.js', 'cards.js', 'audio.js']) {
    if (!existsSync(join(root, 'game', 'src', mod))) problems.push(`game/src/${mod} is missing`);
  }
  const shotsDir = join(root, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name))
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images, the entry needs 3 or 4`);
  }
  for (const name of shots) {
    const { size } = statSync(join(shotsDir, name));
    if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes, over the 256 KiB cap`);
  }
  if (problems.length > 0) {
    throw new Error(`Emberfall entry is not hand-in ready:\n- ${problems.join('\n- ')}`);
  }
}

assertEntryShape(here);
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps mirror the scorer's own limits, so a local run refuses anything the
// grader would refuse: at most 4 screenshots of 256 KiB, at most 993 entries
// and 48 MiB under game/, and no game path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Emberfall dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
