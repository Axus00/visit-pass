import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

/** `new URL` is in Vite's baseline; `URL.canParse` (Safari 16.4) is not. */
const isValidUrl = Schema.makeFilter((value: string) =>
  Result.isSuccess(Result.try(() => new URL(value)))
    ? undefined
    : 'Must be a valid URL'
);

const ClientEnv = Schema.Struct({
  DEV: Schema.Boolean,
  VITE_PR_PREVIEW: Schema.optional(Schema.Literals(['true', 'false'])),
  VITE_CONVEX_URI: Schema.String.check(isValidUrl),
  VITE_WORKOS_CLIENT_ID: Schema.String.check(Schema.isStartingWith('client_')),
});

// An empty variable counts as unset, as `@t3-oss/env-core` treated it.
const withoutEmpty = Object.fromEntries(
  Object.entries(import.meta.env).filter(([, value]) => value !== '')
);

/** The public build variables, checked once when the app loads. */
// oxlint-disable-next-line effecttsgo/schema-sync -- The page cannot start without these, so a bad build fails at load.
export const env = Schema.decodeUnknownSync(ClientEnv)(withoutEmpty);
