import * as Effect from 'effect/Effect';

import { MiddlewareImpl } from '../_generated/server';
import { Auth } from '../_generated/services';
import * as AuthenticationDomain from '../modules/authentication/domain';
import RequireUserIdentity from './RequireUserIdentity.spec';

export default MiddlewareImpl.provides(
  RequireUserIdentity,
  AuthenticationDomain.CurrentUserIdentity,
  Effect.gen(function* () {
    const auth = yield* Auth;

    return yield* auth.getUserIdentity;
  }).pipe(
    Effect.mapError(() => new AuthenticationDomain.NoUserIdentityFoundError())
  )
);
