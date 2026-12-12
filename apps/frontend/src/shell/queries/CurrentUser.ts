import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/** Signed-in Usuario from Convex (`null` until synced by the WorkOS webhook). */
export class CurrentUser extends Query.StreamService<CurrentUser>()(
  'shell/CurrentUser',
  { success: liveResult(refs.public.users.me) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.users.me, () => ({}))
  );
}
