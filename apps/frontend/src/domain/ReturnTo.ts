import { Option, Predicate, Result, Schema } from 'effect';

/** Where sign-in lands when no safe `returnTo` survived the round trip. */
export const fallbackReturnTo = '/app';

/** The `sessionStorage` key `/signin` and `/signup` write and `/callback` consumes. */
export const postLoginReturnToKey = 'postLoginReturnTo';

const authRoutePathname =
  /^\/(?:signin|signup|callback|signout(?:-callback)?)\/?$/;

/** Whether `returnTo` is a same-origin path outside the auth routes. */
export const isSafeReturnTo = (returnTo: unknown): returnTo is string => {
  const isRelativePath =
    Predicate.isString(returnTo) &&
    returnTo.startsWith('/') &&
    !returnTo.startsWith('//');
  if (!isRelativePath) return false;

  const parsed = Result.try(
    () => new URL(returnTo, 'http://app.local').pathname
  );
  return Result.isSuccess(parsed) && !authRoutePathname.test(parsed.success);
};

/** `returnTo` when it is safe, otherwise `/app`. */
export const safeReturnToOrFallback = (returnTo: string | undefined): string =>
  isSafeReturnTo(returnTo) ? returnTo : fallbackReturnTo;

const CallbackState = Schema.fromJsonString(
  Schema.Struct({ returnTo: Schema.optional(Schema.Unknown) })
);

/** The `returnTo` echoed by WorkOS in `/callback?state=…`, or `undefined`. */
export const callbackStateReturnTo = (state: string | undefined): unknown =>
  Predicate.isUndefined(state)
    ? undefined
    : Schema.decodeOption(CallbackState)(state).pipe(
        Option.map((decoded) => decoded.returnTo),
        Option.getOrUndefined
      );

/** Picks the post-login target: echoed `state` wins over `sessionStorage`, else `/app`. */
export const resolveCallbackReturnTo = (options: {
  readonly stateReturnTo: unknown;
  readonly storedReturnTo: string | null;
}): string =>
  [options.stateReturnTo, options.storedReturnTo].find(isSafeReturnTo) ??
  fallbackReturnTo;
