import { WebSocketClient } from '@confect/js';
import { Effect, Predicate, Random, Result } from 'effect';
import { Toaster } from 'effect/ui/kit';

import {
  type UnitAccessError,
  formatUnitAccessError,
} from '#domain/UnitAccess';
import type { CallFailed } from '#session/services/Confect';

export const CALL_FAILED_MESSAGE =
  'No pudimos completar la acción. Inténtalo de nuevo.';

export interface ToastContent {
  readonly type: 'success' | 'error' | 'info';
  readonly title: string;
  readonly description?: string | undefined;
}

/** Unique ids let concurrent notifications stack in the root provider. */
export const showToast = (toaster: Toaster['Service'], content: ToastContent) =>
  Effect.flatMap(Random.nextInt, (n) =>
    toaster.add({ ...content, id: `toast-${n}` })
  );

export const failureToast = (
  error: UnitAccessError | CallFailed
): ToastContent => ({
  type: 'error',
  title:
    error._tag === 'CallFailed'
      ? CALL_FAILED_MESSAGE
      : formatUnitAccessError(error),
});

/** Post the result even if a live update unmounts the submitting component. */
export const toastedMutation = <Args, A>(
  run: (
    args: Args
  ) => Effect.Effect<
    A,
    UnitAccessError | CallFailed,
    WebSocketClient.WebSocketClient
  >,
  title: string | ((args: Args, value: A) => string)
) =>
  Effect.gen(function* () {
    const client = yield* WebSocketClient.WebSocketClient;
    const toaster = yield* Toaster;
    return (args: Args) =>
      run(args).pipe(
        Effect.provideService(WebSocketClient.WebSocketClient, client),
        Effect.result,
        Effect.flatMap((result) => {
          const ok = Result.isSuccess(result);
          const toast: ToastContent = ok
            ? {
                type: 'success',
                title: Predicate.isString(title)
                  ? title
                  : title(args, result.success),
              }
            : failureToast(result.failure);
          return Effect.as(showToast(toaster, toast), ok);
        }),
        Effect.uninterruptible
      );
  });
