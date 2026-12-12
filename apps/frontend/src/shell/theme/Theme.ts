import {
  Context,
  Effect,
  Layer,
  Predicate,
  PubSub,
  Result,
  Schema,
  Stream,
} from 'effect';
import { Command } from 'effect/ui';

import { type Icon, icons } from '@repo/ui';

export const ThemePreference = Schema.Literals(['light', 'dark', 'system']);
export type ThemePreference = typeof ThemePreference.Type;

export const ResolvedTheme = Schema.Literals(['light', 'dark']);
export type ResolvedTheme = typeof ResolvedTheme.Type;

export const ThemeState = Schema.Struct({
  preference: ThemePreference,
  resolved: ResolvedTheme,
});
export type ThemeState = typeof ThemeState.Type;

export const initialThemeState: ThemeState = {
  preference: 'system',
  resolved: 'light',
};

/** Appearance choices in menu and profile order. */
export const themeOptions: ReadonlyArray<{
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: Icon;
}> = [
  { value: 'light', label: 'Claro', icon: icons.Sun },
  { value: 'dark', label: 'Oscuro', icon: icons.Moon },
  { value: 'system', label: 'Según el sistema', icon: icons.Monitor },
];

export const isThemePreference = Schema.is(ThemePreference);

const STORAGE_KEY = 'visit-pass:theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Per-device appearance preference stored in `localStorage` and mirrored to `html.dark`. */
export class Theme extends Context.Service<
  Theme,
  {
    readonly changes: Stream.Stream<ThemeState>;
    readonly get: Effect.Effect<ThemeState>;
    readonly set: (preference: ThemePreference) => Effect.Effect<void>;
  }
>()('shell/Theme') {
  static readonly stateChanges: Stream.Stream<ThemeState, never, Theme> =
    Stream.unwrap(Theme.useSync((theme) => theme.changes));

  static readonly layer: Layer.Layer<Theme> = Layer.effect(
    Theme,
    Effect.gen(function* () {
      // The build-time render of `/` has no document: the page's inline
      // script applies the stored theme, and the browser's Layer follows it.
      if (Predicate.isUndefined(globalThis.document))
        return Theme.of({
          changes: Stream.make(initialThemeState),
          get: Effect.succeed(initialThemeState),
          set: () => Effect.void,
        });

      let sessionPreference: ThemePreference = 'system';
      let current: ThemeState = initialThemeState;
      const media = Predicate.isFunction(globalThis.matchMedia)
        ? globalThis.matchMedia(DARK_QUERY)
        : null;
      const pubsub = yield* PubSub.unbounded<ThemeState>({ replay: 1 });

      const sync = () => {
        const stored = Result.getOrNull(
          Result.try(() => globalThis.localStorage.getItem(STORAGE_KEY))
        );
        const preference = isThemePreference(stored)
          ? stored
          : sessionPreference;
        const resolved: ResolvedTheme =
          preference === 'system'
            ? media?.matches
              ? 'dark'
              : 'light'
            : preference;
        globalThis.document.documentElement.classList.toggle(
          'dark',
          resolved === 'dark'
        );
        current = { preference, resolved };
        PubSub.publishUnsafe(pubsub, current);
      };

      sync();
      const onStorage = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY) sync();
      };
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          globalThis.addEventListener('storage', onStorage);
          media?.addEventListener('change', sync);
        }),
        () =>
          Effect.sync(() => {
            globalThis.removeEventListener('storage', onStorage);
            media?.removeEventListener('change', sync);
          })
      );

      return Theme.of({
        changes: Stream.fromPubSub(pubsub).pipe(
          Stream.changesWith(
            (a, b) => a.preference === b.preference && a.resolved === b.resolved
          )
        ),
        get: Effect.sync(() => current),
        set: (preference) =>
          Effect.sync(() => {
            sessionPreference = preference;
            Result.try(() =>
              globalThis.localStorage.setItem(STORAGE_KEY, preference)
            );
            sync();
          }),
      });
    })
  );
}

/** Updates the device's appearance preference. */
export class ChooseTheme extends Command.Service<ChooseTheme>()(
  'shell/ChooseTheme',
  { args: { preference: ThemePreference } }
) {
  static readonly layer = this.toLayer(
    Theme.useSync(
      (theme) =>
        ({ preference }) =>
          theme.set(preference)
    )
  );
}
