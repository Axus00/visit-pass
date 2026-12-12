import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/**
 * The signed-in Usuario as Convex stores it, pushed by Convex: the profile
 * reads the last sign-in from it. `null` until the WorkOS webhook has synced
 * the person.
 */
export class CurrentUser extends Query.StreamService<CurrentUser>()(
  'shell/CurrentUser',
  { success: liveResult(refs.public.users.me) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.users.me, () => ({}))
  );
}
