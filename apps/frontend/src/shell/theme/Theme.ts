/**
 * The appearance preference: light, dark or the system's, stored per device
 * under `localStorage['visit-pass:theme']` and mirrored onto `<html class>`.
 * The inline script in `index.html` applies it before the first paint; this
 * service takes over once the app mounts.
 *
 * - A preference chosen in another tab, or a system change while the
 *   preference is `system`, reaches every reader.
 * - When site data is blocked the preference still holds for this page.
 *
 * Read it with the `'theme'` subscription
 * (`Stream.map(Theme.stateChanges, …)`) and change it with `ChooseTheme`.
 */
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Queue from 'effect/Queue';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';
import { Command } from 'effect/ui';

import type { Icon } from '@repo/ui';
import { icons } from '@repo/ui';

export const ThemePreference = Schema.Literals(['light', 'dark', 'system']);
export type ThemePreference = typeof ThemePreference.Type;

export const ResolvedTheme = Schema.Literals(['light', 'dark']);
export type ResolvedTheme = typeof ResolvedTheme.Type;

/** The stored preference and the theme it resolves to right now. */
export const ThemeState = Schema.Struct({
  preference: ThemePreference,
  resolved: ResolvedTheme,
});
export type ThemeState = typeof ThemeState.Type;

export const initialThemeState: ThemeState = {
  preference: 'system',
  resolved: 'light',
};

/** The appearance choices, in the order the menu and the profile list them. */
export const themeOptions: ReadonlyArray<{
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: Icon;
}> = [
  { value: 'light', label: 'Claro', icon: icons.Sun },
  { value: 'dark', label: 'Oscuro', icon: icons.Moon },
  { value: 'system', label: 'Según el sistema', icon: icons.Monitor },
];

const storageKey = 'visit-pass:theme';
const darkQuery = '(prefers-color-scheme: dark)';

const isThemePreference = Schema.is(ThemePreference);

export class Theme extends Context.Service<
  Theme,
  {
    /** The current state, then every change. */
    readonly changes: Stream.Stream<ThemeState>;
    readonly get: Effect.Effect<ThemeState>;
    /** Applies `preference` in this page and stores it when site data allows. */
    readonly set: (preference: ThemePreference) => Effect.Effect<void>;
  }
>()('shell/Theme') {
  /** The theme now, then every change, for a component's Subscription. */
  static readonly stateChanges: Stream.Stream<ThemeState, never, Theme> =
    Stream.unwrap(Theme.useSync((theme) => theme.changes));

  /**
   * The browser's theme: it reads and writes `localStorage`, follows the
   * `storage` event and `prefers-color-scheme`, and toggles `html.dark`
   * while the Layer is open.
   */
  static readonly layer: Layer.Layer<Theme> = Layer.effect(
    Theme,
    Effect.gen(function* () {
      /** The last preference chosen in this page; outlives a blocked storage write. */
      let sessionPreference: ThemePreference = 'system';

      const media = Predicate.isFunction(globalThis.matchMedia)
        ? globalThis.matchMedia(darkQuery)
        : null;

      const read = (): ThemeState => {
        const stored = Result.getOrNull(
          Result.try(() => globalThis.localStorage.getItem(storageKey))
        );
        const preference = isThemePreference(stored)
          ? stored
          : sessionPreference;
        const prefersDark = media?.matches ?? false;
        const resolved: ResolvedTheme =
          preference === 'system'
            ? prefersDark
              ? 'dark'
              : 'light'
            : preference;
        return { preference, resolved };
      };

      const state = yield* SubscriptionRef.make(read());
      const refresh = Effect.suspend(() => SubscriptionRef.set(state, read()));

      // Listeners register at once, so a change right after the Layer builds
      // is never missed; the queue holds it until the fiber below reads it.
      const outside = yield* Queue.unbounded<void>();
      const signal = () => {
        Queue.offerUnsafe(outside, undefined);
      };
      const onStorage = (event: StorageEvent) => {
        if (event.key === storageKey) signal();
      };
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          globalThis.addEventListener('storage', onStorage);
          media?.addEventListener('change', signal);
        }),
        () =>
          Effect.sync(() => {
            globalThis.removeEventListener('storage', onStorage);
            media?.removeEventListener('change', signal);
          })
      );
      yield* Stream.fromQueue(outside).pipe(
        Stream.runForEach(() => refresh),
        Effect.forkScoped
      );

      const changes = SubscriptionRef.changes(state).pipe(
        Stream.changesWith(
          (a, b) => a.preference === b.preference && a.resolved === b.resolved
        )
      );

      yield* changes.pipe(
        Stream.runForEach(({ resolved }) =>
          Effect.sync(() =>
            globalThis.document.documentElement.classList.toggle(
              'dark',
              resolved === 'dark'
            )
          )
        ),
        Effect.forkScoped
      );

      return Theme.of({
        changes,
        get: SubscriptionRef.get(state),
        set: (preference) =>
          Effect.suspend(() => {
            sessionPreference = preference;
            Result.try(() =>
              globalThis.localStorage.setItem(storageKey, preference)
            );
            return refresh;
          }),
      });
    })
  );
}

/** Chooses the appearance, from the account menu or the profile. */
export class ChooseTheme extends Command.Service<ChooseTheme>()(
  'shell/ChooseTheme',
  { args: { preference: ThemePreference } }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Theme,
      (theme) =>
        ({ preference }) =>
          theme.set(preference)
    )
  );
}
