import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/**
 * Every Membresía of the active Unidad residencial, pushed by Convex. Only an
 * Administrador may read it: the others get the typed `RoleRequiredError`.
 * Unit-scoped, so disable it while the session has no Organization.
 */
export class MembershipList extends Query.StreamService<MembershipList>()(
  'memberships/MembershipList',
  { success: liveResult(refs.public.memberships.list) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.memberships.list, () => ({}))
  );
}
