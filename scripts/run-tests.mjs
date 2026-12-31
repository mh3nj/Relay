/**
 * Web test runner.
 *
 * The test files import TypeScript modules without file extensions and use the
 * "@/..." alias, so plain `node --test` cannot load most of them. This script
 * bundles each test file with esbuild into a temporary folder, then runs the
 * bundles with Node's built-in test runner.
 */
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const srcDir = path.join(root, "src");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "relay-tests-"));

function findTests(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findTests(full));
    else if (entry.isFile() && entry.name.endsWith(".test.ts")) found.push(full);
  }
  return found;
}

const testFiles = findTests(srcDir).sort();
if (testFiles.length === 0) {
  console.error("No test files found under src/.");
  process.exit(1);
}

const bundles = [];
for (const file of testFiles) {
  const name = path.relative(root, file).replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs");
  const outfile = path.join(outDir, name);
  await build({
    entryPoints: [file],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    logLevel: "silent",
  });
  bundles.push(outfile);
}

const result = spawnSync(process.execPath, ["--test", ...bundles], {
  stdio: "inherit",
  cwd: root,
});

fs.rmSync(outDir, { recursive: true, force: true });
process.exit(result.status ?? 1);
