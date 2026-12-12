import * as Predicate from 'effect/Predicate';
import type { Html } from 'effect/ui/html';

import { Button, Icon, icons } from '@repo/ui';

/** What a failed page tells the person, as the React route error did. */
export const routeErrorMessage =
  'Un error inesperado interrumpió esta página. Inténtalo de nuevo o recarga la página si el problema continúa.';

/**
 * The full-screen "Algo salió mal" screen a failed page shows. "Intentar de
 * nuevo" sends `onRetry`, which the caller answers by remounting the page.
 * `debugMessage` shows only in development, under "Detalles para desarrollo".
 */
export const RouteErrorScreen = <M>(
  h: Html.H<M>,
  options: {
    readonly onRetry: M;
    readonly message?: string | undefined;
    readonly debugMessage?: string | undefined;
  }
) => {
  const showsDebugMessage =
    import.meta.env.DEV &&
    Predicate.isNotUndefined(options.debugMessage) &&
    options.debugMessage.length > 0;

  return h.main
    .class(
      'fixed inset-0 z-50 grid min-h-dvh place-items-center overflow-hidden bg-background px-6 text-foreground'
    )
    .children(
      h.div.class(
        'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,hsl(var(--destructive)/0.12),transparent_28%),radial-gradient(circle_at_20%_84%,hsl(var(--primary)/0.12),transparent_26%)]'
      ),
      h.div.class(
        'pointer-events-none absolute top-1/2 left-1/2 h-136 w-136 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-border/70'
      ),
      h.section
        .class(
          'relative flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-border/70 bg-card/90 px-7 py-9 text-center shadow-2xl shadow-black/10 backdrop-blur-xl sm:px-10 sm:py-11'
        )
        .attr('aria-labelledby', 'default-route-error-title')
        .children(
          h.div
            .class(
              'relative grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive ring-8 ring-destructive/5'
            )
            .children(
              Icon(h, icons.CircleAlert, { class: 'size-9', strokeWidth: 1.8 })
            ),
          h.div
            .class('space-y-3')
            .children(
              h.h1
                .id('default-route-error-title')
                .class('text-lg tracking-tight')
                .children('Algo salió mal'),
              h.p
                .class('leading-6 text-balance text-muted-foreground')
                .children(options.message ?? routeErrorMessage)
            ),
          h.div
            .class('flex w-full flex-col gap-3 sm:flex-row sm:justify-center')
            .children(
              Button(h, { size: 'lg' })
                .on('click', options.onRetry)
                .children(Icon(h, icons.RefreshCw), 'Intentar de nuevo')
            ),
          showsDebugMessage
            ? h.details
                .class(
                  'w-full rounded-2xl bg-muted/50 px-4 py-3 text-left text-xs text-muted-foreground'
                )
                .children(
                  h.summary
                    .class('cursor-pointer font-medium')
                    .children('Detalles para desarrollo'),
                  h.pre
                    .class(
                      'mt-3 max-h-36 overflow-auto wrap-break-word whitespace-pre-wrap'
                    )
                    .children(options.debugMessage ?? '')
                )
            : null
        )
    );
};

/** TanStack Router's default not-found markup, which the React app kept. */
export const NotFoundScreen = <M>(h: Html.H<M>) => h.p.children('Not Found');
