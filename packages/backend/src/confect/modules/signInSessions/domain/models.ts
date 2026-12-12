import * as Schema from 'effect/Schema';

/**
 * The refresh token, kept where no page script can read it (ADR 0012).
 * `__Host-` pins it to the exact app host, `Secure` and `Path=/`.
 */
export const REFRESH_TOKEN_COOKIE = '__Host-visit-pass-refresh-token';

/**
 * AuthKit renews on a page load only when this readable cookie names its
 * client ID. It holds no secret.
 */
export const SESSION_MARKER_COOKIE = 'workos-has-session';

/** Never outlives what WorkOS accepts: its longest session is 365 days. */
export const SESSION_COOKIE_MAX_AGE = '365 days';

/** The statuses `@workos-inc/authkit-js` retries a renewal on. */
export const AUTHKIT_RETRIED_STATUSES: ReadonlySet<number> = new Set([
  408, 429, 500, 502, 503, 504,
]);

/** The authenticate body AuthKit sends after a sign-in redirect. */
export const ExchangeSignInCodeDto = Schema.Struct({
  grant_type: Schema.Literal('authorization_code'),
  client_id: Schema.String,
  code: Schema.String,
  code_verifier: Schema.String,
});

export type ExchangeSignInCodeDto = typeof ExchangeSignInCodeDto.Type;

/** The authenticate body AuthKit sends to renew; the token comes from the cookie. */
export const RenewSignInDto = Schema.Struct({
  grant_type: Schema.Literal('refresh_token'),
  client_id: Schema.String,
  organization_id: Schema.optional(Schema.String),
});

export type RenewSignInDto = typeof RenewSignInDto.Type;

export const AuthenticateDto = Schema.Union([
  ExchangeSignInCodeDto,
  RenewSignInDto,
]);

export type AuthenticateDto = typeof AuthenticateDto.Type;

/** An error body in WorkOS's own shape, which AuthKit reads. */
export type ErrorReplyBody = {
  readonly error: string;
  readonly error_description: string;
};

/** What the backend sends WorkOS to authenticate. */
export type WorkOSGrant =
  | {
      readonly _tag: 'Code';
      readonly code: string;
      readonly codeVerifier: string;
    }
  | {
      readonly _tag: 'RefreshToken';
      readonly refreshToken: string;
      readonly organizationId: string | undefined;
    };

/** WorkOS's answer to an authenticate call. */
export type WorkOSReply =
  | {
      /** `body` is AuthKit's wire shape, without the refresh token. */
      readonly _tag: 'Authenticated';
      readonly body: Readonly<Record<string, unknown>>;
      readonly refreshToken: string;
    }
  | {
      readonly _tag: 'Refused';
      readonly status: number;
      readonly body: ErrorReplyBody;
    };

/** What happens to the refresh-token cookie after WorkOS answers. */
export type RefreshTokenChange =
  | { readonly _tag: 'Keep' }
  | { readonly _tag: 'Set'; readonly refreshToken: string }
  | { readonly _tag: 'Clear' };

/** How an authenticate call ended, for the route to encode. */
export type AuthenticateOutcome =
  | {
      /** WorkOS's reply without any refresh token, and the cookie change. */
      readonly _tag: 'WorkOSReplied';
      readonly status: number;
      readonly body: Readonly<Record<string, unknown>>;
      readonly refreshToken: RefreshTokenChange;
    }
  /** A renewal from a browser with no cookie; WorkOS is not called. */
  | { readonly _tag: 'NoRefreshToken' }
  /** WorkOS could not be reached; the cookie stays for AuthKit's retry. */
  | { readonly _tag: 'WorkOSUnreachable' };
