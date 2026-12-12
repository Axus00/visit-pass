import { useCallback, useState } from 'react';

import { useAction } from '@confect/react';
import { useAuth } from '@workos-inc/authkit-react';
import * as Result from 'effect/Result';

import refs from '@repo/backend/refs';
import { toast } from '@repo/ui';

import {
  type ResidentialUnitId,
  formatUnitAccessError,
} from './unit-access.models';

export function useEnterUnit() {
  const { switchToOrganization } = useAuth();
  const ensureUnitAccess = useAction(refs.public.memberships.ensureUnitAccess);
  const [enteringUnitId, setEnteringUnitId] =
    useState<ResidentialUnitId | null>(null);
  /** WorkOS must mirror the local Membresías before the session switches to the unit. */
  const enterUnit = useCallback(
    (residentialUnitId: ResidentialUnitId) => {
      setEnteringUnitId(residentialUnitId);

      return ensureUnitAccess({ residentialUnitId })
        .then(async (result) => {
          if (Result.isFailure(result)) {
            toast.error(formatUnitAccessError(result.failure));
            return false;
          }

          await switchToOrganization({ organizationId: result.success });
          return true;
        })
        .catch(() => {
          toast.error(
            'No pudimos entrar a la Unidad residencial. Inténtalo de nuevo.'
          );
          return false;
        })
        .finally(() => setEnteringUnitId(null));
    },
    [ensureUnitAccess, switchToOrganization]
  );

  return { enterUnit, enteringUnitId };
}
