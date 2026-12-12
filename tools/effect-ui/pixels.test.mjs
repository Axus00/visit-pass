import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { PNG } from 'pngjs';

import { compare, verify } from './pixels.mjs';

test('detects a one-channel change and marks only the changed pixel', () => {
  const image = new PNG({ width: 2, height: 1 });
  image.data.fill(255);
  const a = PNG.sync.write(image);
  image.data[6]--;
  const b = PNG.sync.write(image);
  assert.equal(compare(a, a).changed, 0);
  const result = compare(a, b);
  assert.equal(result.changed, 1);
  assert.deepEqual(
    [...PNG.sync.read(result.diff).data.slice(4)],
    [255, 0, 90, 255]
  );
  assert.throws(
    () => compare(a, PNG.sync.write(new PNG({ width: 1, height: 2 }))),
    /dimensions/
  );
});

test('rejects absent, incomplete, unstable, or replaced baselines', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'vp-pixels-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cases = [{ file: 'a.png', width: 1, height: 1 }];
  const image = new PNG({ width: 1, height: 1 });
  const capture = (name) =>
    writeFileSync(join(dir, name, 'a.png'), PNG.sync.write(image));
  for (const name of ['before', 'after', 'repeat']) mkdirSync(join(dir, name));
  assert.throws(() => verify(dir, 'after', cases), /repeatability/);
  capture('before');
  assert.equal(verify(dir, 'repeat', cases).passed, false);
  image.data.fill(255);
  capture('repeat');
  assert.equal(verify(dir, 'repeat', cases).passed, false);
  capture('before');
  assert.equal(verify(dir, 'repeat', cases).passed, true);
  assert.equal(verify(dir, 'after', cases).passed, false);
  capture('after');
  assert.equal(verify(dir, 'after', cases).passed, true);
  image.data[0]--;
  capture('before');
  capture('after');
  assert.match(
    verify(dir, 'after', cases).results[0].error,
    /Baseline changed/
  );
});
