/**
 * Regenerates src/flatnode/openapi.ts from Flatnode's published OpenAPI document.
 *
 *   npm run flatnode:types            rewrite the file
 *   npm run flatnode:types -- --check  fail if the committed file is stale (CI)
 *
 * The file is committed so a fresh clone type-checks without network access. When the
 * API changes, this script's diff is the whole change, reviewed like any other.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const SPEC = process.env.FLATNODE_OPENAPI ?? 'https://docs.flatnode.net/openapi.yaml';
const TARGET = 'src/flatnode/openapi.ts';
const check = process.argv.includes('--check');

const dir = mkdtempSync(join(tmpdir(), 'flatnode-types-'));
const out = join(dir, 'openapi.ts');
const run = spawnSync('npx', ['openapi-typescript', SPEC, '--default-non-nullable=false', '-o', out], { stdio: 'inherit' });
if (run.status !== 0) {
  rmSync(dir, { recursive: true, force: true });
  process.exit(run.status ?? 1);
}

const fresh = readFileSync(out, 'utf8');
rmSync(dir, { recursive: true, force: true });

if (check) {
  const current = readFileSync(TARGET, 'utf8');
  if (current !== fresh) {
    console.error(`${TARGET} is out of date with ${SPEC}. Run: npm run flatnode:types`);
    process.exit(1);
  }
  console.log(`${TARGET} matches ${SPEC}`);
} else {
  writeFileSync(TARGET, fresh);
  console.log(`wrote ${TARGET} from ${SPEC}`);
}
