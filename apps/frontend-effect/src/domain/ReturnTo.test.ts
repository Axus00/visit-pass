import { describe, expect, it } from '@effect/vitest';

import {
  callbackStateReturnTo,
  fallbackReturnTo,
  isSafeReturnTo,
  resolveCallbackReturnTo,
  safeReturnToOrFallback,
} from './ReturnTo.ts';

describe('isSafeReturnTo', () => {
  it('allows same-origin paths and rejects protocol-relative URLs', () => {
    expect(isSafeReturnTo('/dashboard')).toBe(true);
    expect(isSafeReturnTo('/app?tab=runs')).toBe(true);
    expect(isSafeReturnTo('//evil.example')).toBe(false);
    expect(isSafeReturnTo('https://evil.example')).toBe(false);
    expect(isSafeReturnTo(undefined)).toBe(false);
  });

  it('rejects auth-entry destinations to avoid recursive returnTo values', () => {
    for (const path of [
      '/signin',
      '/signup',
      '/callback',
      '/signout',
      '/signout-callback',
      '/signin/',
      '/signin?returnTo=%2Fdashboard',
      '/signin?returnTo=%2Fsignin%3FreturnTo%3D%252Fdashboard',
    ]) {
      expect(isSafeReturnTo(path), path).toBe(false);
    }
  });

  it('falls back to /app for anything unsafe or missing', () => {
    expect(safeReturnToOrFallback('/app/perfil')).toBe('/app/perfil');
    expect(safeReturnToOrFallback('/signin')).toBe(fallbackReturnTo);
    expect(safeReturnToOrFallback(undefined)).toBe('/app');
  });
});

describe('callbackStateReturnTo', () => {
  it('reads returnTo from the JSON state WorkOS echoes', () => {
    expect(callbackStateReturnTo('{"returnTo":"/app/perfil"}')).toBe(
      '/app/perfil'
    );
  });

  it('ignores a missing or malformed state', () => {
    expect(callbackStateReturnTo(undefined)).toBeUndefined();
    expect(callbackStateReturnTo('not json')).toBeUndefined();
    expect(callbackStateReturnTo('{}')).toBeUndefined();
  });
});

describe('resolveCallbackReturnTo', () => {
  it('prefers the WorkOS state over the copy stored by the sign-in tab', () => {
    expect(
      resolveCallbackReturnTo({
        stateReturnTo: '/l/main/customers/abc',
        storedReturnTo: '/l/main/dashboard',
      })
    ).toBe('/l/main/customers/abc');
  });

  it('lands on the state target when sign-in finishes in a tab without stored state', () => {
    expect(
      resolveCallbackReturnTo({
        stateReturnTo: '/l/main/customers/abc',
        storedReturnTo: null,
      })
    ).toBe('/l/main/customers/abc');
  });

  it('falls back to the stored copy when the state is missing or unsafe', () => {
    for (const stateReturnTo of [undefined, '//evil.example', '/signin']) {
      expect(
        resolveCallbackReturnTo({
          stateReturnTo,
          storedReturnTo: '/l/main/customers/abc',
        })
      ).toBe('/l/main/customers/abc');
    }
  });

  it('falls back to the app root when nothing safe is available', () => {
    expect(
      resolveCallbackReturnTo({
        stateReturnTo: 'https://evil.example',
        storedReturnTo: '/callback',
      })
    ).toBe(fallbackReturnTo);
  });
});
