import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/** Live Membresías of the active Unidad residencial; unit-scoped. */
export class MembershipList extends Query.StreamService<MembershipList>()(
  'memberships/MembershipList',
  { success: liveResult(refs.public.memberships.list) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.memberships.list, () => ({}))
  );
}
