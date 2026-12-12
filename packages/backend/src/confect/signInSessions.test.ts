import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import { afterEach, beforeEach, expect, vi } from 'vitest';

import * as TestConfect from './test.setup';

const REFRESH_COOKIE = '__Host-visit-pass-refresh-token';
const MARKER_COOKIE = 'workos-has-session';
/** `WORKOS_CLIENT_ID` in `vitest.config.ts`. */
const CLIENT_ID = 'client_test';
const API_KEY = 'sk_test_sign_in_sessions';

const workOSFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('WORKOS_API_KEY', API_KEY);
  // `http.ts` also mounts the AuthKit webhook, which needs its secret.
  vi.stubEnv('WORKOS_WEBHOOK_SECRET', 'test_webhook_secret');
  vi.stubGlobal('fetch', workOSFetch);
  workOSFetch.mockReset();
  workOSFetch.mockRejectedValue(new Error('Unexpected WorkOS call'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const workOSReplies = (status: number, body: Record<string, unknown>) =>
  workOSFetch.mockResolvedValueOnce(Response.json(body, { status }));

const sentToWorkOS = async (index = 0) => {
  const call = workOSFetch.mock.calls[index];
  if (Predicate.isUndefined(call))
    throw new Error(`WorkOS got no call ${index}`);
  const request = new Request(...call);
  const body: unknown = await request.json();
  return { url: request.url, body };
};

const fetchRoute = Effect.fnUntraced(function* (
  path: string,
  init?: RequestInit
) {
  const confect = yield* TestConfect.TestConfect;
  return yield* confect.fetch(path, init);
}, Effect.provide(TestConfect.layer));

/** AuthKit's own call: same-origin JSON, with the browser's cookies. */
const authenticate = (
  body: Record<string, unknown>,
  {
    cookie,
    headers = {},
  }: { cookie?: string; headers?: Record<string, string> } = {}
) =>
  fetchRoute('/user_management/authenticate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      ...(cookie ? { cookie: `${REFRESH_COOKIE}=${cookie}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });

const setCookies = (response: Response) =>
  new Map(
    response.headers.getSetCookie().map((line) => {
      const [pair = '', ...attributes] = line.split(/;\s*/);
      const [name = '', value = ''] = pair.split('=');
      return [
        name,
        { value, attributes: attributes.map((a) => a.toLowerCase()) },
      ];
    })
  );

const json = (response: Response) =>
  Effect.promise((): Promise<unknown> => response.json());

const codeExchange = {
  grant_type: 'authorization_code',
  client_id: CLIENT_ID,
  code: 'code_test',
  code_verifier: 'verifier_test',
};

const renewal = {
  grant_type: 'refresh_token',
  client_id: CLIENT_ID,
  organization_id: 'org_test',
};

const workOSUser = {
  object: 'user',
  id: 'user_test',
  email: 'agent@example.org',
  email_verified: true,
  profile_picture_url: null,
  name: 'Agent Example',
  first_name: 'Agent',
  last_name: 'Example',
  last_sign_in_at: '2026-12-01T10:00:00.000Z',
  locale: null,
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  external_id: null,
  metadata: {},
};

const signedIn = (refreshToken: string, accessToken = 'access_test') => ({
  user: workOSUser,
  access_token: accessToken,
  refresh_token: refreshToken,
  organization_id: 'org_test',
  authentication_method: 'Password',
});

describe('signing in', () => {
  it.effect(
    'keeps the refresh token in an HttpOnly cookie and out of the reply',
    () =>
      Effect.gen(function* () {
        workOSReplies(200, signedIn('refresh_first'));

        const response = yield* authenticate(codeExchange);

        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(yield* json(response)).toEqual({
          user: workOSUser,
          access_token: 'access_test',
          organization_id: 'org_test',
          authentication_method: 'Password',
        });
        const cookies = setCookies(response);
        expect(cookies.get(REFRESH_COOKIE)?.value).toBe('refresh_first');
        expect(cookies.get(REFRESH_COOKIE)?.attributes).toEqual(
          expect.arrayContaining([
            'httponly',
            'secure',
            'samesite=strict',
            'path=/',
          ])
        );
        expect(cookies.get(REFRESH_COOKIE)?.attributes).not.toContainEqual(
          expect.stringMatching(/^domain=/)
        );
        expect(cookies.get(MARKER_COOKIE)?.value).toBe(CLIENT_ID);
        expect(cookies.get(MARKER_COOKIE)?.attributes).not.toContain(
          'httponly'
        );
      })
  );

  it.effect('exchanges the code with WorkOS as a confidential client', () =>
    Effect.gen(function* () {
      workOSReplies(200, signedIn('refresh_first'));

      yield* authenticate(codeExchange);

      const sent = yield* Effect.promise(() => sentToWorkOS());
      expect(sent).toEqual({
        url: 'https://api.workos.com/user_management/authenticate',
        body: { ...codeExchange, client_secret: API_KEY },
      });
    })
  );

  it.effect('passes a refused code on and sets no cookie', () =>
    Effect.gen(function* () {
      workOSReplies(400, {
        error: 'invalid_grant',
        error_description: 'The code has expired.',
      });

      const response = yield* authenticate(codeExchange);

      expect(response.status).toBe(400);
      expect(yield* json(response)).toEqual({
        error: 'invalid_grant',
        error_description: 'The code has expired.',
      });
      expect(response.headers.getSetCookie()).toEqual([]);
    })
  );
});

describe('renewing', () => {
  it.effect('sends the cookie token to WorkOS and rotates the cookie', () =>
    Effect.gen(function* () {
      workOSReplies(200, signedIn('refresh_second', 'access_second'));

      const response = yield* authenticate(renewal, {
        cookie: 'refresh_first',
      });

      expect(response.status).toBe(200);
      const body = yield* json(response);
      expect(body).toMatchObject({ access_token: 'access_second' });
      expect(body).not.toHaveProperty('refresh_token');
      const sent = yield* Effect.promise(() => sentToWorkOS());
      expect(sent.body).toEqual({
        ...renewal,
        refresh_token: 'refresh_first',
        client_secret: API_KEY,
      });
      expect(setCookies(response).get(REFRESH_COOKIE)?.value).toBe(
        'refresh_second'
      );
    })
  );

  it.effect(
    'answers a browser with no cookie as WorkOS would, without calling it',
    () =>
      Effect.gen(function* () {
        const response = yield* authenticate(renewal);

        expect(response.status).toBe(400);
        expect(yield* json(response)).toEqual({
          error: 'invalid_request',
          error_description: 'Missing refresh token.',
        });
        expect(workOSFetch).not.toHaveBeenCalled();
        expect(setCookies(response).get(MARKER_COOKIE)?.attributes).toContain(
          'max-age=0'
        );
      })
  );

  it.effect.each([400, 401, 501])(
    'drops the cookies when WorkOS refuses the token with a %i AuthKit does not retry',
    (status) =>
      Effect.gen(function* () {
        workOSReplies(status, {
          error: 'invalid_grant',
          error_description: 'Session has already ended.',
        });

        const response = yield* authenticate(renewal, {
          cookie: 'refresh_ended',
        });

        expect(response.status).toBe(status);
        const cookies = setCookies(response);
        expect(cookies.get(REFRESH_COOKIE)?.value).toBe('');
        expect(cookies.get(REFRESH_COOKIE)?.attributes).toContain('max-age=0');
        expect(cookies.get(MARKER_COOKIE)?.attributes).toContain('max-age=0');
      })
  );

  it.effect('passes on the reason WorkOS refused the token', () =>
    Effect.gen(function* () {
      workOSReplies(400, {
        error: 'invalid_grant',
        error_description: 'Session has already ended.',
      });

      const response = yield* authenticate(renewal, {
        cookie: 'refresh_ended',
      });

      expect(yield* json(response)).toEqual({
        error: 'invalid_grant',
        error_description: 'Session has already ended.',
      });
    })
  );

  it.effect.each([
    [501, false],
    [503, true],
  ] as const)(
    'judges a %i error page that is not JSON by its status',
    ([status, keepsCookie]) =>
      Effect.gen(function* () {
        workOSFetch.mockResolvedValueOnce(
          new Response('<html>error</html>', { status })
        );

        const response = yield* authenticate(renewal, {
          cookie: 'refresh_first',
        });

        expect(response.status).toBe(status);
        expect(setCookies(response).has(REFRESH_COOKIE)).toBe(!keepsCookie);
      })
  );

  it.effect.each([429, 503])(
    'keeps the cookie through a %i, so AuthKit retries',
    (status) =>
      Effect.gen(function* () {
        workOSReplies(status, { error: 'busy', message: 'Try again.' });

        const response = yield* authenticate(renewal, {
          cookie: 'refresh_first',
        });

        expect(response.status).toBe(status);
        expect(response.headers.getSetCookie()).toEqual([]);
        // The SDK does not retry: AuthKit does, with the cookie as it stands.
        expect(workOSFetch).toHaveBeenCalledTimes(1);
      })
  );

  it.effect(
    'answers a retryable 502 and keeps the cookie when WorkOS is unreachable',
    () =>
      Effect.gen(function* () {
        workOSFetch.mockRejectedValueOnce(new TypeError('network down'));

        const response = yield* authenticate(renewal, {
          cookie: 'refresh_first',
        });

        expect(response.status).toBe(502);
        expect(response.headers.getSetCookie()).toEqual([]);
      })
  );
});

describe('refusing', () => {
  it.effect.each([
    ['a cross-site request', { 'sec-fetch-site': 'cross-site' }],
    [
      'a same-site request from another host',
      { 'sec-fetch-site': 'same-site' },
    ],
    ['a body that is not JSON', { 'content-type': 'text/plain' }],
  ] as const)('refuses %s without calling WorkOS', ([, headers]) =>
    Effect.gen(function* () {
      const response = yield* authenticate(renewal, {
        cookie: 'refresh_first',
        headers,
      });

      expect(response.status).toBe(403);
      expect(workOSFetch).not.toHaveBeenCalled();
      expect(response.headers.getSetCookie()).toEqual([]);
    })
  );

  it.effect('refuses a malformed body', () =>
    Effect.gen(function* () {
      const response = yield* authenticate({ grant_type: 'password' });

      expect(response.status).toBe(400);
      expect(yield* json(response)).toMatchObject({
        error: 'invalid_request',
      });
      expect(workOSFetch).not.toHaveBeenCalled();
    })
  );

  it.effect('refuses another application', () =>
    Effect.gen(function* () {
      const response = yield* authenticate(
        { ...renewal, client_id: 'client_other' },
        { cookie: 'refresh_first' }
      );

      expect(response.status).toBe(400);
      expect(yield* json(response)).toMatchObject({ error: 'invalid_client' });
      expect(workOSFetch).not.toHaveBeenCalled();
      expect(response.headers.getSetCookie()).toEqual([]);
    })
  );
});

describe('WorkOS pages', () => {
  it.effect('sends sign-in on to WorkOS with the same query', () =>
    Effect.gen(function* () {
      const response = yield* fetchRoute(
        '/user_management/authorize?client_id=client_test&state=%7B%7D'
      );

      expect(response.status).toBe(302);
      expect(response.headers.get('location')).toBe(
        'https://api.workos.com/user_management/authorize?client_id=client_test&state=%7B%7D'
      );
    })
  );

  it.effect(
    'drops the cookies on sign-out before WorkOS ends the session',
    () =>
      Effect.gen(function* () {
        const response = yield* fetchRoute(
          '/user_management/sessions/logout?session_id=session_test&return_to=https%3A%2F%2Fapp.example%2Fsignout-callback',
          {
            headers: {
              cookie: `${REFRESH_COOKIE}=refresh_first`,
              'sec-fetch-site': 'same-origin',
            },
          }
        );

        expect(response.status).toBe(302);
        expect(response.headers.get('location')).toBe(
          'https://api.workos.com/user_management/sessions/logout?session_id=session_test&return_to=https%3A%2F%2Fapp.example%2Fsignout-callback'
        );
        const cookies = setCookies(response);
        expect(cookies.get(REFRESH_COOKIE)?.attributes).toContain('max-age=0');
        expect(cookies.get(MARKER_COOKIE)?.attributes).toContain('max-age=0');
      })
  );

  it.effect(
    'refuses a sign-out another site started and keeps the cookies',
    () =>
      Effect.gen(function* () {
        const response = yield* fetchRoute(
          '/user_management/sessions/logout?session_id=session_test',
          { headers: { 'sec-fetch-site': 'cross-site' } }
        );

        expect(response.status).toBe(403);
        expect(response.headers.getSetCookie()).toEqual([]);
      })
  );
});
