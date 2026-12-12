import { Query } from 'effect/ui';

import refs from '@repo/backend/refs';

import { follow, liveResult } from '#session/services/Confect';

/** The active Unidad residencial's Apartamentos, pushed by Convex. */
export class ApartmentList extends Query.StreamService<ApartmentList>()(
  'apartments/ApartmentList',
  { success: liveResult(refs.public.apartments.list) }
) {
  static readonly layer = this.toLayer(
    follow(refs.public.apartments.list, () => ({}))
  );
}
