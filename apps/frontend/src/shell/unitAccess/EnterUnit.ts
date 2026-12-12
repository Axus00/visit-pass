import { AppRoute } from '#routes';
import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { Command, Router } from 'effect/ui';
import { Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';

import { showToast } from '#memberships/commands/Toasts';
import { formatUnitAccessError } from '#memberships/domain/UnitAccess';
import * as Confect from '#session/services/Confect';
import { Session } from '#session/services/Session';

/** The React app's fallback when entering a unit fails with no typed error. */
export const enterUnitFailedMessage =
  'No pudimos entrar a la Unidad residencial. Inténtalo de nuevo.';

/**
 * Enters a Unidad residencial: WorkOS is first brought in line with the
 * caller's local Membresías (`ensureUnitAccess`), and only then does the
 * session switch to the unit's Organization. A refusal toasts its reason and
 * leaves the session where it was.
 *
 * Succeeds with whether the session switched. A switch remounts every page
 * under the new session's query cache, which interrupts the component that
 * issued this, so the body is uninterruptible: `thenOpenApp` navigates to
 * `/app` from here, not from a message.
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

      const fail = (title: string) =>
        showToast(toaster, { type: 'error', title }).pipe(Effect.as(false));

      return ({ residentialUnitId, thenOpenApp }) =>
        Effect.gen(function* () {
          const access = yield* Confect.action(
            refs.public.memberships.ensureUnitAccess,
            { residentialUnitId }
          ).pipe(
            Effect.provideService(WebSocketClient.WebSocketClient, client),
            Effect.result
          );
          if (Result.isFailure(access)) {
            const error = access.failure;
            return yield* fail(
              error._tag === 'CallFailed'
                ? enterUnitFailedMessage
                : formatUnitAccessError(error)
            );
          }

          const switched = yield* Effect.result(
            session.switchToOrganization(access.success)
          );
          if (Result.isFailure(switched))
            return yield* fail(enterUnitFailedMessage);

          if (thenOpenApp) yield* router.navigate(AppRoute.AppHome.href());
          return true;
        }).pipe(Effect.uninterruptible);
    })
  );
}

/** Opens `/app` for a unit the session is already in, as the profile's Entrar does. */
export class OpenApp extends Command.Service<OpenApp>()('shell/OpenApp', {
  args: {},
  success: Router.Outcome,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) => () => router.navigate(AppRoute.AppHome.href())
    )
  );
}
