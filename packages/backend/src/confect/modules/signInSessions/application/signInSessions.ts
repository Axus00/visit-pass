import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Match from 'effect/Match';
import * as Predicate from 'effect/Predicate';

import * as Domain from '../domain';

/** Calls WorkOS's authenticate endpoint as this backend, with its API key. */
export class WorkOSAuthentication extends Context.Service<
  WorkOSAuthentication,
  {
    readonly exchangeCode: (args: {
      readonly code: string;
      readonly codeVerifier: string;
    }) => Effect.Effect<Domain.WorkOSReply, Domain.WorkOSUnreachableError>;
    readonly renew: (args: {
      readonly refreshToken: string;
      readonly organizationId: string | undefined;
    }) => Effect.Effect<Domain.WorkOSReply, Domain.WorkOSUnreachableError>;
  }
>()(
  '@repo/backend/confect/modules/signInSessions/application/WorkOSAuthentication'
) {}

/**
 * The cookie change for WorkOS's reply: a success sets the new token, a
 * refusal gets `onRefused`.
 */
const replied = (
  reply: Domain.WorkOSReply,
  onRefused: (status: number) => Domain.RefreshTokenChange
): Domain.AuthenticateOutcome =>
  Match.valueTags(reply, {
    Authenticated: ({ body, refreshToken }) => ({
      _tag: 'WorkOSReplied' as const,
      status: 200,
      body,
      refreshToken: { _tag: 'Set' as const, refreshToken },
    }),
    Refused: ({ status, body }) => ({
      _tag: 'WorkOSReplied' as const,
      status,
      body,
      refreshToken: onRefused(status),
    }),
  });

/**
 * Answers AuthKit's authenticate call on the app's own host (ADR 0012). A
 * sign-in's code exchange and every renewal go to WorkOS from here, and the
 * refresh token moves only between WorkOS and the HttpOnly cookie.
 */
export class SignInSessions extends Context.Service<SignInSessions>()(
  '@repo/backend/confect/modules/signInSessions/application/SignInSessions',
  {
    make: Effect.gen(function* () {
      const workOS = yield* WorkOSAuthentication;

      const authenticate = Effect.fn('SignInSessions.authenticate')(function* (
        dto: Domain.AuthenticateDto,
        cookieRefreshToken: string | undefined
      ) {
        return yield* Match.value(dto).pipe(
          Match.discriminatorsExhaustive('grant_type')({
            authorization_code: (exchange) =>
              workOS
                .exchangeCode({
                  code: exchange.code,
                  codeVerifier: exchange.code_verifier,
                })
                .pipe(
                  // A refused code leaves any earlier session's cookie alone.
                  Effect.map((reply) =>
                    replied(reply, () => ({ _tag: 'Keep' }))
                  )
                ),
            refresh_token: (renewal) =>
              Predicate.isUndefined(cookieRefreshToken)
                ? Effect.succeed<Domain.AuthenticateOutcome>({
                    _tag: 'NoRefreshToken',
                  })
                : workOS
                    .renew({
                      refreshToken: cookieRefreshToken,
                      organizationId: renewal.organization_id,
                    })
                    .pipe(
                      // AuthKit retries these; any other refusal means the
                      // token is dead, so the cookie goes with the session.
                      Effect.map((reply) =>
                        replied(reply, (status) =>
                          Domain.AUTHKIT_RETRIED_STATUSES.has(status)
                            ? { _tag: 'Keep' }
                            : { _tag: 'Clear' }
                        )
                      )
                    ),
          }),
          Effect.catchTag('SignInSessions/WorkOSUnreachableError', (error) =>
            Effect.logWarning('WorkOS could not be reached', error.cause).pipe(
              Effect.as<Domain.AuthenticateOutcome>({
                _tag: 'WorkOSUnreachable',
              })
            )
          )
        );
      });

      return { authenticate } as const;
    }),
  }
) {
  static readonly layer: Layer.Layer<
    SignInSessions,
    never,
    WorkOSAuthentication
  > = Layer.effect(this, this.make);
}
