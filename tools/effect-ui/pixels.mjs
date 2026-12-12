import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as Result from 'effect/Result';
import { PNG } from 'pngjs';

import { matrix } from './matrix.mjs';

// Compare decoded RGBA, including anti-aliased edges. No pixel tolerance or masks.
export function compare(before, after) {
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  const { width, height } = a;
  if (width !== b.width || height !== b.height)
    throw new Error('Screenshot dimensions changed');
  const diff = new PNG({ width, height });
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const mismatch = a.data.readUInt32LE(i) !== b.data.readUInt32LE(i);
    if (mismatch) changed++;
    const gray = 160 + Math.round(a.data[i + 1] / 3);
    diff.data[i] = mismatch ? 255 : gray;
    diff.data[i + 1] = mismatch ? 0 : gray;
    diff.data[i + 2] = mismatch ? 90 : gray;
    diff.data[i + 3] = 255;
  }
  return {
    changed,
    width,
    height,
    diff: changed ? PNG.sync.write(diff) : null,
  };
}

export function verify(directory, candidate, cases = matrix) {
  if (!['repeat', 'after'].includes(candidate))
    throw new Error('Expected repeat or after');
  const report = join(directory, candidate + '-report');
  mkdirSync(report, { recursive: true });
  const seal = join(directory, 'baseline.json');
  const locked = existsSync(seal)
    ? JSON.parse(readFileSync(seal, 'utf8'))
    : null;
  if (!locked && candidate === 'after')
    throw new Error('Run the repeatability check first');
  const hashes = {};
  const results = cases.map(({ file, width, height }) => {
    const diffPath = join(report, file);
    return Result.getOrElse(
      Result.try(() => {
        const original = readFileSync(join(directory, 'before', file));
        hashes[file] = createHash('sha256').update(original).digest('hex');
        if (locked && locked[file] !== hashes[file])
          throw new Error('Baseline changed');
        const result = compare(
          original,
          readFileSync(join(directory, candidate, file))
        );
        if (result.width !== width || result.height !== height)
          throw new Error('Wrong viewport or device scale');
        if (result.diff) writeFileSync(diffPath, result.diff);
        return { file, changed: result.changed, total: width * height };
      }),
      (error) => ({ file, error: error.message })
    );
  });
  const failures = results.filter((r) => r.changed !== 0);
  const passed = failures.length === 0 && results.length > 0;
  if (passed && !locked)
    writeFileSync(seal, JSON.stringify(hashes, null, 2), { flag: 'wx' });
  const summary = {
    passed,
    count: results.length,
    failed: failures.length,
    results,
  };
  writeFileSync(join(report, 'results.json'), JSON.stringify(summary, null, 2));
  const rows = results
    .map(
      (
        r
      ) => `<section><h2>${r.file} · ${r.error ? 'Capture error' : r.changed + ' changed pixels'}</h2>
  <div>${['before', candidate, ...(r.changed ? [candidate + '-report'] : [])].map((folder) => `<a href="../${folder}/${r.file}"><img loading="lazy" alt="${folder}" src="../${folder}/${r.file}"></a>`).join('')}</div></section>`
    )
    .join('');
  writeFileSync(
    join(report, 'index.html'),
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visit Pass pixel audit</title><style>body{font:15px system-ui;margin:2rem}div{display:flex;gap:12px;flex-wrap:wrap}a{flex:1;min-width:240px}img{max-width:100%;max-height:580px;border:1px solid #ccc}h2{font-size:1rem}section{margin-bottom:2rem}</style><h1>${results.length - failures.length} / ${results.length} exact matches</h1><p>Original, ${candidate}, and changed pixels in pink where applicable. Click any screenshot to inspect at full size.</p>${rows}`
  );
  return summary;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const summary = verify(resolve('.cache/effect-ui'), process.argv[2]);
  console.log(
    JSON.stringify({
      passed: summary.passed,
      count: summary.count,
      failed: summary.failed,
    })
  );
  if (!summary.passed) process.exitCode = 1;
}
