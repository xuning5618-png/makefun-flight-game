// SKYLANCE: Aurora Squadron — dossier builder for make.fun.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the vendored make.fun game library, exactly the way
// the bounty scorer recomputes it. Paths are resolved from this file's
// own URL (import.meta.url), never from the process working directory,
// because the scoring environment runs with cwd=/.
// Usage: MAKEFUN_OUTPUT_DIR=./out node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(here, 'out');
mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// Only text_max_bytes shapes the dossier bytes; the other caps merely
// refuse, so they stay unset here just as the scorer leaves them.
const dossier = buildDossier(outDir, { text_max_bytes: 163840 });
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('SKYLANCE dossier.json written:', dossier.length, 'bytes ->', outDir);
