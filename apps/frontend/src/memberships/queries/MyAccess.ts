import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/** Live Membresías and pending Invitaciones for the signed-in Usuario. */
export class MyAccess extends Query.StreamService<MyAccess>()(
  'memberships/MyAccess',
  { success: liveResult(refs.public.memberships.myAccess) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.memberships.myAccess, () => ({}))
  );
}
