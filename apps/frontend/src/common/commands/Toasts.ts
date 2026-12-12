import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import * as Random from 'effect/Random';
import type { Toaster } from 'effect/ui/kit';

import {
  type UnitAccessError,
  formatUnitAccessError,
} from '#domain/UnitAccess';
import type { CallFailed } from '#session/services/Confect';

/**
 * The toast for a call that failed with no typed error: a server bug or a
 * lost connection. React left such a rejection unhandled outside Entrar; the
 * text follows Entrar's own fallback, "No pudimos entrar a la Unidad
 * residencial. Inténtalo de nuevo."
 */
export const CALL_FAILED_MESSAGE =
  'No pudimos completar la acción. Inténtalo de nuevo.';

/** What a toast says, as React's `toast.success`, `toast.error` and `toast.info` took it. */
export interface ToastContent {
  readonly type: 'success' | 'error' | 'info';
  readonly title: string;
  readonly description?: string | undefined;
}

/**
 * Shows a toast through the root's `Toaster`, which outlives the component
 * that issued the Command. Every toast gets its own id, so toasts stack as
 * Sonner's did.
 */
export const showToast = (
  toaster: Toaster['Service'],
  content: ToastContent
): Effect.Effect<void> =>
  Effect.flatMap(
    Effect.map(Random.nextInt, (n) => `toast-${n}`),
    (id) =>
      toaster.add({
        id,
        type: content.type,
        title: content.title,
        ...(Predicate.isUndefined(content.description)
          ? {}
          : { description: content.description }),
      })
  );

/** The toast for a failed call: the typed error's text, as React showed it, or the generic one. */
export const failureToast = (
  error: UnitAccessError | CallFailed
): ToastContent => ({
  type: 'error',
  title:
    error._tag === 'CallFailed'
      ? CALL_FAILED_MESSAGE
      : formatUnitAccessError(error),
});
