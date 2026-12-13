// Lanternfall — entrypoint (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in a
// desktop browser, or run `node serve.ts` and visit http://localhost:8080).
// This program hands the entry in: it copies game/ and screenshots/ from
// beside this file into the output directory and writes dossier.json there
// with the vendored make.fun library, exactly as the kit specifies.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly and early, before writing anything, if the entry is incomplete:
// the gate wants game/index.html plus 3 or 4 screenshots beside this file.
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('Lanternfall: game/index.html is missing beside main.ts');
  process.exit(1);
}
const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((name) => !name.startsWith('.')).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  console.error(`Lanternfall: screenshots/ holds ${shotCount} files, the gate wants 3 or 4`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Lanternfall handed in: dossier.json (${dossier.length} bytes) written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Lanternfall: the dossier library refused this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
