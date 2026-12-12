import { beforeEach, describe, expect, it } from '@effect/vitest';

import { postLoginReturnToKey } from '#domain/ReturnTo';

import { consumeCallbackReturnTo } from './CallbackPage.ts';

describe('consumeCallbackReturnTo', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('uses the stored copy when the state has none', () => {
    sessionStorage.setItem(postLoginReturnToKey, '/app/perfil');
    expect(consumeCallbackReturnTo(undefined)).toBe('/app/perfil');
  });

  it('clears the stored copy even when the state wins', () => {
    sessionStorage.setItem(postLoginReturnToKey, '/l/main/dashboard');
    expect(
      consumeCallbackReturnTo('{"returnTo":"/l/main/customers/abc"}')
    ).toBe('/l/main/customers/abc');
    expect(consumeCallbackReturnTo(undefined)).toBe('/app');
  });
});
