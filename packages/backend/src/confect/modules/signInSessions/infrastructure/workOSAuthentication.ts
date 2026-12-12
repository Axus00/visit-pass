import {
  BadRequestException,
  ConflictException,
  GenericServerException,
  NotFoundException,
  OauthException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@workos-inc/node/worker';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Match from 'effect/Match';
import * as Predicate from 'effect/Predicate';

import { env } from '#convex/_generated/server';

import * as WorkOS from '../../workos';
import * as Application from '../application';
import * as Domain from '../domain';

/** Gives up well before Convex's HTTP action limit, so AuthKit sees a retryable status. */
const AUTHENTICATE_TIMEOUT_MILLIS = 15_000;

const refused = (
  status: number,
  error: string,
  description: string
): Domain.WorkOSReply => ({
  _tag: 'Refused',
  status,
  body: { error, error_description: description },
});

/**
 * The SDK raises an HTTP answer from WorkOS as one of its exceptions, which
 * carries the status, and an error page that is not JSON as a `ParseError`
 * inside a plain `Error`. Anything else never reached WorkOS's API.
 */
const toRefusal = (cause: unknown): Domain.WorkOSReply | null => {
  if (cause instanceof OauthException)
    return refused(
      cause.status,
      cause.error ?? 'invalid_request',
      cause.errorDescription ?? cause.message
    );
  const isStatusException =
    cause instanceof GenericServerException ||
    cause instanceof UnauthorizedException ||
    cause instanceof NotFoundException ||
    cause instanceof ConflictException ||
    cause instanceof UnprocessableEntityException ||
    cause instanceof BadRequestException;
  if (isStatusException) {
    const hasErrorCode =
      Predicate.hasProperty(cause, 'code') && Predicate.isString(cause.code);
    return refused(
      cause.status,
      hasErrorCode ? cause.code : 'workos_error',
      cause.message
    );
  }
  const parseError = cause instanceof Error ? cause.cause : undefined;
  const pageStatus = Predicate.hasProperty(parseError, 'rawStatus')
    ? parseError.rawStatus
    : undefined;
  return Predicate.isNumber(pageStatus)
    ? refused(pageStatus, 'server_error', 'WorkOS answered with an error page.')
    : null;
};

/**
 * Authenticates with WorkOS through its SDK as a confidential client, with the
 * deployment's API key. The SDK does not retry: AuthKit retries a renewal
 * itself, and a second try could send a refresh token WorkOS already rotated.
 */
export const workOSAuthenticationLayer = Layer.effect(
  Application.WorkOSAuthentication,
  Effect.gen(function* () {
    const workos = yield* WorkOS.WorkOSClient;
    const clientId = env.WORKOS_CLIENT_ID;

    return Application.WorkOSAuthentication.of({
      authenticate: (grant) =>
        workos
          .use((client) =>
            Match.valueTags(grant, {
              Code: ({ code, codeVerifier }) =>
                client.userManagement.authenticateWithCode({
                  clientId,
                  code,
                  codeVerifier,
                }),
              RefreshToken: ({ refreshToken, organizationId }) =>
                client.userManagement.authenticateWithRefreshToken({
                  clientId,
                  refreshToken,
                  ...(Predicate.isUndefined(organizationId)
                    ? {}
                    : { organizationId }),
                }),
            })
          )
          .pipe(
            // AuthKit reads WorkOS's snake_case answer, which the SDK read into
            // camelCase. The refresh token leaves the body here.
            Effect.map((response): Domain.WorkOSReply => ({
              _tag: 'Authenticated',
              refreshToken: response.refreshToken,
              body: {
                user: {
                  object: response.user.object,
                  id: response.user.id,
                  email: response.user.email,
                  email_verified: response.user.emailVerified,
                  profile_picture_url: response.user.profilePictureUrl,
                  name: response.user.name,
                  first_name: response.user.firstName,
                  last_name: response.user.lastName,
                  last_sign_in_at: response.user.lastSignInAt,
                  locale: response.user.locale,
                  created_at: response.user.createdAt,
                  updated_at: response.user.updatedAt,
                  external_id: response.user.externalId,
                  metadata: response.user.metadata,
                },
                access_token: response.accessToken,
                organization_id: response.organizationId,
                authentication_method: response.authenticationMethod,
                impersonator: response.impersonator,
              },
            })),
            Effect.catch((error) => {
              const refusal = toRefusal(error.cause);
              return Predicate.isNull(refusal)
                ? Effect.fail(
                    new Domain.WorkOSUnreachableError({ cause: error.cause })
                  )
                : Effect.succeed(refusal);
            })
          ),
    });
  })
).pipe(
  Layer.provide(
    Layer.effect(
      WorkOS.WorkOSClient,
      Effect.suspend(() =>
        WorkOS.WorkOSClient.make({
          apiKey: env.WORKOS_API_KEY,
          clientId: env.WORKOS_CLIENT_ID,
          maxRetries: 0,
          timeout: AUTHENTICATE_TIMEOUT_MILLIS,
        }).pipe(
          // Only a deployment without its WorkOS keys fails this; no request can fix it.
          Effect.orDie
        )
      )
    )
  )
);
