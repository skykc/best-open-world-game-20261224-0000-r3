// Hand-in program for TIDEBRIDGE VALE.
//
// The game itself is plain static files under game/ beside this file.
// This program's only job is packaging: copy game/ and screenshots/ into
// the output directory (the grader's /output, or MAKEFUN_OUTPUT_DIR when
// run locally) and write dossier.json beside them using the vendored
// dossier builder, so the judge reads exactly the files that were built.
//
// Every path is resolved from this file's own location, never from the
// working directory, so the program runs the same from any directory.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps the entry is packaged under: dossier text budget, at most four
// screenshots of at most 256 KiB each, and the game tree size limits.
const packagingCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function packageEntry(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree(join(repoRoot, "game"), join(outputDir, "game"));
  const shots = join(repoRoot, "screenshots");
  if (existsSync(shots)) {
    copyTree(shots, join(outputDir, "screenshots"));
  } else {
    mkdirSync(join(outputDir, "screenshots"), { recursive: true });
  }
  const dossier = buildDossier(outputDir, packagingCaps);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(
    `tidebridge-vale: packaged game, screenshots and dossier.json (${dossier.length} bytes) into ${outputDir}`,
  );
}

try {
  packageEntry();
} catch (error) {
  console.error(
    `tidebridge-vale: packaging refused: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
