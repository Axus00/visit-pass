import { AppRoute } from '#routes';
import { WebSocketClient } from '@confect/js';
import { Effect, Predicate, Schema } from 'effect';
import { Command, Router } from 'effect/ui';
import { Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';

import { showToast } from '#common/commands/Toasts';
import { formatUnitAccessError } from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';
import { Session } from '#session/services/Session';

export const enterUnitFailedMessage =
  'No pudimos entrar a la Unidad residencial. Inténtalo de nuevo.';

/**
 * Syncs WorkOS with the caller's local Membresías, then switches the session
 * to that Organization. Uninterruptible so the switch's remount doesn't cut
 * off `thenOpenApp` navigation.
 */
export class EnterUnit extends Command.Service<EnterUnit>()('shell/EnterUnit', {
  args: {
    residentialUnitId: Id('residentialUnits'),
    thenOpenApp: Schema.Boolean,
  },
  success: Schema.Boolean,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const session = yield* Session;
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      const router = yield* Router.Router;

      return ({ residentialUnitId, thenOpenApp }) =>
        Effect.gen(function* () {
          const organizationId = yield* Confect.action(
            refs.public.memberships.ensureUnitAccess,
            { residentialUnitId }
          ).pipe(
            Effect.provideService(WebSocketClient.WebSocketClient, client)
          );
          yield* session
            .switchToOrganization(organizationId)
            .pipe(Effect.mapError(() => enterUnitFailedMessage));
          if (thenOpenApp) yield* router.navigate(AppRoute.AppHome.href());
          return true;
        }).pipe(
          Effect.catch((error) =>
            showToast(toaster, {
              type: 'error',
              title: Predicate.isString(error)
                ? error
                : error._tag === 'CallFailed'
                  ? enterUnitFailedMessage
                  : formatUnitAccessError(error),
            }).pipe(Effect.as(false))
          ),
          Effect.uninterruptible
        );
    })
  );
}
