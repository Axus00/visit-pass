import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

/** Where sign-in lands when no safe `returnTo` survived the round trip. */
export const fallbackReturnTo = '/app';

/** The `sessionStorage` key `/signin` and `/signup` write and `/callback` consumes. */
export const postLoginReturnToKey = 'postLoginReturnTo';

const authRoutePathname =
  /^\/(?:signin|signup|callback|signout(?:-callback)?)\/?$/;

/**
 * Whether `returnTo` is a same-origin path outside the auth routes: it starts
 * with `/` but not `//`, parses as a URL, and its path is not `/signin`,
 * `/signup`, `/callback`, `/signout` or `/signout-callback`.
 */
export const isSafeReturnTo = (returnTo: unknown): returnTo is string => {
  const isPath =
    Predicate.isString(returnTo) &&
    returnTo.startsWith('/') &&
    !returnTo.startsWith('//');
  if (!isPath) return false;

  const pathname = Result.try(
    () => new URL(returnTo, 'http://app.local').pathname
  );
  return (
    Result.isSuccess(pathname) && !authRoutePathname.test(pathname.success)
  );
};

/** `returnTo` when it is safe, otherwise `/app`. */
export const safeReturnToOrFallback = (returnTo: string | undefined): string =>
  isSafeReturnTo(returnTo) ? returnTo : fallbackReturnTo;

const CallbackState = Schema.fromJsonString(
  Schema.Struct({ returnTo: Schema.optional(Schema.Unknown) })
);

/**
 * The `returnTo` WorkOS echoed in the callback's `state` search value, which
 * holds the JSON that `signIn({ state })` sent. Anything else is `undefined`.
 */
export const callbackStateReturnTo = (state: string | undefined): unknown => {
  if (Predicate.isUndefined(state)) return undefined;
  return Schema.decodeOption(CallbackState)(state).pipe(
    Option.map((decoded) => decoded.returnTo),
    Option.getOrUndefined
  );
};

/**
 * Picks where to land after the WorkOS redirect. The `state` echoed in the
 * callback URL wins because it survives finishing sign-in in another tab; the
 * stored copy only exists in the tab that started sign-in.
 */
export const resolveCallbackReturnTo = (options: {
  readonly stateReturnTo: unknown;
  readonly storedReturnTo: string | null;
}): string =>
  [options.stateReturnTo, options.storedReturnTo].find(isSafeReturnTo) ??
  fallbackReturnTo;
