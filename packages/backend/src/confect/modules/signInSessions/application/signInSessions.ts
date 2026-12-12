import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Match from 'effect/Match';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';

import * as Domain from '../domain';

/** Calls WorkOS's authenticate endpoint as this backend, with its API key. */
export class WorkOSAuthentication extends Context.Service<
  WorkOSAuthentication,
  {
    readonly authenticate: (
      grant: Domain.WorkOSGrant
    ) => Effect.Effect<Domain.WorkOSReply, Domain.WorkOSUnreachableError>;
  }
>()(
  '@repo/backend/confect/modules/signInSessions/application/WorkOSAuthentication'
) {}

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
      ): Effect.fn.Return<Domain.AuthenticateOutcome> {
        const grant = Match.value(dto).pipe(
          Match.discriminatorsExhaustive('grant_type')({
            authorization_code: (exchange): Domain.WorkOSGrant => ({
              _tag: 'Code',
              code: exchange.code,
              codeVerifier: exchange.code_verifier,
            }),
            refresh_token: (renewal): Domain.WorkOSGrant | null =>
              Predicate.isUndefined(cookieRefreshToken)
                ? null
                : {
                    _tag: 'RefreshToken',
                    refreshToken: cookieRefreshToken,
                    organizationId: renewal.organization_id,
                  },
          })
        );
        if (Predicate.isNull(grant)) return { _tag: 'NoRefreshToken' };

        const sent = yield* Effect.result(workOS.authenticate(grant));
        if (Result.isFailure(sent)) {
          yield* Effect.logWarning(
            'WorkOS could not be reached',
            sent.failure.cause
          );
          return { _tag: 'WorkOSUnreachable' };
        }

        return Match.valueTags(sent.success, {
          Authenticated: ({ body, refreshToken }) => ({
            _tag: 'WorkOSReplied' as const,
            status: 200,
            body,
            refreshToken: { _tag: 'Set' as const, refreshToken },
          }),
          Refused: ({ status, body }) => {
            // AuthKit retries these statuses with the cookie as it stands. Any
            // other refused renewal means the token is dead, so the cookie goes
            // with the session. A refused code leaves an earlier session alone.
            const isDeadSession =
              grant._tag === 'RefreshToken' &&
              !Domain.AUTHKIT_RETRIED_STATUSES.has(status);
            return {
              _tag: 'WorkOSReplied' as const,
              status,
              body,
              refreshToken: isDeadSession
                ? { _tag: 'Clear' as const }
                : { _tag: 'Keep' as const },
            };
          },
        });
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
