import type { createClient } from '@workos-inc/authkit-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { liveAuthKit } from './Session.ts';

type AuthKit = Awaited<ReturnType<typeof createClient>>;

const CLIENT_ID = 'client_test';

const accessToken = (name: string) => {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sid: 'session_test',
    iat: 1_000,
    exp: 4_600,
    org_id: 'org_test',
    name,
  })}.test-signature`;
};

const user = {
  object: 'user',
  id: 'user_test',
  email: 'agent@example.org',
  email_verified: true,
  first_name: 'Agent',
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
};

/** The backend's reply on the app host: never a refresh token. */
const appHostReply = (name: string) =>
  Response.json({
    user,
    access_token: accessToken(name),
    organization_id: 'org_test',
  });

const fetchMock = vi.fn<typeof fetch>();

const request = (index: number) => {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`Missing request ${index}`);
  return new Request(...call);
};

const start = (options: { location: string; isDevServer: boolean }) =>
  liveAuthKit({
    clientId: CLIENT_ID,
    location: new URL(options.location),
    isDevServer: options.isDevServer,
  })(() => undefined) as Promise<AuthKit>;

const signInCallback = () => {
  history.replaceState(null, '', '/callback?code=code_test');
  sessionStorage.setItem('workos:code-verifier', 'verifier_test');
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockRejectedValue(new Error('Unexpected network request'));
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'workos-has-session=; max-age=0';
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/');
});

describe('liveAuthKit in a build', () => {
  it('signs in, renews and signs out through the page host without holding the refresh token', async () => {
    fetchMock
      .mockResolvedValueOnce(appHostReply('first'))
      .mockResolvedValueOnce(appHostReply('renewed'));
    signInCallback();

    const client = await start({
      location: 'https://visit.example.test',
      isDevServer: false,
    });
    try {
      expect(request(0).url).toBe(
        'https://visit.example.test/user_management/authenticate'
      );
      expect(request(0).credentials).toBe('include');
      expect(client.getUser()).toMatchObject({ id: 'user_test' });

      await client.getAccessToken({ forceRefresh: true });
      expect(request(1).url).toBe(
        'https://visit.example.test/user_management/authenticate'
      );
      expect(request(1).credentials).toBe('include');
      expect(await request(1).json()).toEqual({
        client_id: CLIENT_ID,
        grant_type: 'refresh_token',
        organization_id: 'org_test',
      });
      expect(Object.keys(localStorage)).toEqual([]);

      const signInUrl = new URL(await client.getSignInUrl());
      expect(`${signInUrl.origin}${signInUrl.pathname}`).toBe(
        'https://visit.example.test/user_management/authorize'
      );
      expect(signInUrl.searchParams.get('redirect_uri')).toBe(
        'https://visit.example.test/callback'
      );

      await client.signOut({ navigate: false });
      expect(request(2).url).toBe(
        'https://visit.example.test/user_management/sessions/logout?session_id=session_test'
      );
    } finally {
      client.dispose();
    }
  });

  it('renews on a reload when the readable marker names this client', async () => {
    fetchMock.mockResolvedValueOnce(appHostReply('reloaded'));
    document.cookie = `workos-has-session=${CLIENT_ID}`;

    const client = await start({
      location: 'https://visit.example.test',
      isDevServer: false,
    });
    try {
      expect(request(0).url).toBe(
        'https://visit.example.test/user_management/authenticate'
      );
      expect(client.getUser()).toMatchObject({ id: 'user_test' });
    } finally {
      client.dispose();
    }
  });

  it('keeps the port of a local production preview', async () => {
    fetchMock.mockResolvedValueOnce(appHostReply('first'));
    signInCallback();

    const client = await start({
      location: 'http://localhost:5434',
      isDevServer: false,
    });
    try {
      expect(request(0).url).toBe(
        'http://localhost:5434/user_management/authenticate'
      );
      expect(Object.keys(localStorage)).toEqual([]);
    } finally {
      client.dispose();
    }
  });
});

describe('liveAuthKit on the dev server', () => {
  it('calls WorkOS directly and keeps the refresh token in localStorage', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        user,
        access_token: accessToken('first'),
        refresh_token: 'refresh_test',
        organization_id: 'org_test',
      })
    );
    signInCallback();

    const client = await start({
      location: 'http://localhost:5434',
      isDevServer: true,
    });
    try {
      expect(request(0).url).toBe(
        'https://api.workos.com/user_management/authenticate'
      );
      expect(localStorage.getItem(`workos:refresh-token:${CLIENT_ID}`)).toBe(
        'refresh_test'
      );
    } finally {
      client.dispose();
    }
  });
});
