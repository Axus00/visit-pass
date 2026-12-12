import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Match from 'effect/Match';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import {
  HttpRouter,
  type HttpServerRequest,
  HttpServerResponse,
} from 'effect/http';

import { env } from '#convex/_generated/server';

import * as SignInSessions from './modules/signInSessions';

const WORKOS_API_ORIGIN = 'https://api.workos.com';

const NO_STORE = { 'cache-control': 'no-store' } as const;

const refreshTokenCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
} as const;

const markerCookieOptions = {
  secure: true,
  sameSite: 'strict',
  path: '/',
} as const;

const expireSessionCookies = (
  response: HttpServerResponse.HttpServerResponse
) =>
  response.pipe(
    HttpServerResponse.expireCookieUnsafe(
      SignInSessions.REFRESH_TOKEN_COOKIE,
      refreshTokenCookieOptions
    ),
    HttpServerResponse.expireCookieUnsafe(
      SignInSessions.SESSION_MARKER_COOKIE,
      markerCookieOptions
    )
  );

const errorReply = (status: number, error: string, description: string) =>
  HttpServerResponse.jsonUnsafe(
    { error, error_description: description },
    { status, headers: NO_STORE }
  );

/**
 * A cross-site page can only send JSON after a CORS preflight it never
 * passes, and `Sec-Fetch-Site` stops a same-site page on another host.
 * SameSite=Strict keeps the cookie off cross-site requests besides. A browser
 * too old for `Sec-Fetch-Site` sends none.
 */
const checkIsSameOriginJson = (
  request: HttpServerRequest.HttpServerRequest
) => {
  const contentType = request.headers['content-type'] ?? '';
  const fetchSite = request.headers['sec-fetch-site'];
  const isJson =
    contentType.split(';')[0]?.trim().toLowerCase() === 'application/json';
  const isSameOrigin =
    Predicate.isUndefined(fetchSite) || fetchSite === 'same-origin';
  return isJson && isSameOrigin;
};

const authenticateRoute = HttpRouter.add(
  'POST',
  '/user_management/authenticate',
  (request) =>
    Effect.gen(function* () {
      const signInSessions = yield* SignInSessions.SignInSessions;

      if (!checkIsSameOriginJson(request))
        return errorReply(403, 'forbidden', 'Cross-site request refused.');

      const decoded = yield* request.json.pipe(
        Effect.flatMap(
          Schema.decodeUnknownEffect(SignInSessions.AuthenticateDto)
        ),
        Effect.option
      );
      if (Option.isNone(decoded))
        return errorReply(400, 'invalid_request', 'Malformed request.');
      if (decoded.value.client_id !== env.WORKOS_CLIENT_ID)
        return errorReply(400, 'invalid_client', 'Unknown client.');

      const outcome = yield* signInSessions.authenticate(
        decoded.value,
        request.cookies[SignInSessions.REFRESH_TOKEN_COOKIE]
      );

      return Match.valueTags(outcome, {
        WorkOSReplied: ({ status, body, refreshToken }) => {
          const reply = HttpServerResponse.jsonUnsafe(body, {
            status,
            headers: NO_STORE,
          });
          return Match.valueTags(refreshToken, {
            Keep: () => reply,
            Set: ({ refreshToken: token }) =>
              reply.pipe(
                HttpServerResponse.setCookieUnsafe(
                  SignInSessions.REFRESH_TOKEN_COOKIE,
                  token,
                  {
                    ...refreshTokenCookieOptions,
                    maxAge: SignInSessions.SESSION_COOKIE_MAX_AGE,
                  }
                ),
                HttpServerResponse.setCookieUnsafe(
                  SignInSessions.SESSION_MARKER_COOKIE,
                  env.WORKOS_CLIENT_ID,
                  {
                    ...markerCookieOptions,
                    maxAge: SignInSessions.SESSION_COOKIE_MAX_AGE,
                  }
                )
              ),
            Clear: () => expireSessionCookies(reply),
          });
        },
        // WorkOS's own wording for a renewal without a token, so AuthKit signs out.
        NoRefreshToken: () =>
          expireSessionCookies(
            errorReply(400, 'invalid_request', 'Missing refresh token.')
          ),
        // A status AuthKit retries; the cookie stays.
        WorkOSUnreachable: () =>
          errorReply(
            502,
            'temporarily_unavailable',
            'WorkOS could not be reached.'
          ),
      });
    })
);

/** Sends a WorkOS page request on to WorkOS with the same query. */
const workOSRedirect = (
  request: HttpServerRequest.HttpServerRequest,
  path: string
) => {
  const { search } = new URL(request.url, WORKOS_API_ORIGIN);
  return HttpServerResponse.redirect(`${WORKOS_API_ORIGIN}${path}${search}`, {
    headers: NO_STORE,
  });
};

const authorizeRoute = HttpRouter.add(
  'GET',
  '/user_management/authorize',
  (request) =>
    Effect.succeed(workOSRedirect(request, '/user_management/authorize'))
);

/**
 * Drops the cookies first, so this browser cannot renew whatever WorkOS
 * answers. Refuses a request another site started; AuthKit navigates here
 * from the app itself.
 */
const logoutRoute = HttpRouter.add(
  'GET',
  '/user_management/sessions/logout',
  (request) => {
    const fetchSite = request.headers['sec-fetch-site'];
    const isFromThisApp =
      Predicate.isUndefined(fetchSite) ||
      fetchSite === 'same-origin' ||
      fetchSite === 'none';
    return Effect.succeed(
      isFromThisApp
        ? expireSessionCookies(
            workOSRedirect(request, '/user_management/sessions/logout')
          )
        : errorReply(403, 'forbidden', 'Cross-site request refused.')
    );
  }
);

/**
 * AuthKit's API on the app's own host (ADR 0012). The frontend's host
 * forwards `/user_management/*` here.
 */
export const signInSessionRoutes = Layer.mergeAll(
  authenticateRoute,
  authorizeRoute,
  logoutRoute
).pipe(
  HttpRouter.provideRequest(
    SignInSessions.SignInSessions.layer.pipe(
      Layer.provide(SignInSessions.workOSAuthenticationLayer)
    )
  )
);
