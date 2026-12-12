// Checks a folder of captures against the sealed baseline hashes, for example a
// baseline rebuilt from `git archive` of the fixture commit:
//
//   node tools/effect-ui/seal.mjs <folder> [baseline.json]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import * as Predicate from 'effect/Predicate';

import { matrix } from './matrix.mjs';

const [folder, sealPath = '.cache/effect-ui/baseline.json'] =
  process.argv.slice(2);
if (Predicate.isUndefined(folder))
  throw new Error('Usage: node tools/effect-ui/seal.mjs <folder> [seal]');

const seal = JSON.parse(readFileSync(resolve(sealPath), 'utf8'));
const mismatches = matrix
  .map(({ file }) => {
    const hash = createHash('sha256')
      .update(readFileSync(join(resolve(folder), file)))
      .digest('hex');
    return seal[file] === hash ? null : file;
  })
  .filter(Predicate.isNotNull);

const sealedCases = Object.keys(seal).length;
console.log(
  JSON.stringify({
    matched: matrix.length - mismatches.length,
    count: matrix.length,
    sealedCases,
    mismatches,
  })
);
if (mismatches.length > 0 || sealedCases !== matrix.length)
  process.exitCode = 1;
