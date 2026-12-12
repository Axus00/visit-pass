import { afterEach, assert, describe, it, vi } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Stream from 'effect/Stream';

import { Theme } from './Theme.ts';

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('Theme', () => {
  it.effect('reads back the chosen preference and darkens the page', () =>
    Effect.gen(function* () {
      const theme = yield* Theme;
      yield* theme.set('dark');

      assert.deepStrictEqual(yield* theme.get, {
        preference: 'dark',
        resolved: 'dark',
      });
      yield* Theme.stateChanges.pipe(
        Stream.filter(({ resolved }) => resolved === 'dark'),
        Stream.runHead
      );
      yield* Effect.yieldNow;
      assert.isTrue(document.documentElement.classList.contains('dark'));
      assert.strictEqual(
        window.localStorage.getItem('visit-pass:theme'),
        'dark'
      );
    }).pipe(Effect.provide(Theme.layer))
  );

  it.effect('follows a preference chosen in another tab', () =>
    Effect.gen(function* () {
      const theme = yield* Theme;
      assert.strictEqual((yield* theme.get).preference, 'system');

      window.localStorage.setItem('visit-pass:theme', 'dark');
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'visit-pass:theme' })
      );

      const followed = yield* Theme.stateChanges.pipe(
        Stream.filter(({ preference }) => preference === 'dark'),
        Stream.runHead
      );
      assert.deepStrictEqual(Option.getOrNull(followed), {
        preference: 'dark',
        resolved: 'dark',
      });
    }).pipe(Effect.provide(Theme.layer))
  );

  it.effect(
    'keeps the chosen preference for the page when site data is blocked',
    () =>
      Effect.gen(function* () {
        vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
          throw new DOMException('Blocked', 'SecurityError');
        });
        const theme = yield* Theme;
        yield* theme.set('dark');

        assert.deepStrictEqual(yield* theme.get, {
          preference: 'dark',
          resolved: 'dark',
        });
      }).pipe(Effect.provide(Theme.layer))
  );
});
