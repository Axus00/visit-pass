import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/**
 * The signed-in person's Membresías and pending Invitaciones, pushed by
 * Convex. `null` until the WorkOS webhook has synced the person.
 */
export class MyAccess extends Query.StreamService<MyAccess>()(
  'memberships/MyAccess',
  { success: liveResult(refs.public.memberships.myAccess) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.memberships.myAccess, () => ({}))
  );
}
