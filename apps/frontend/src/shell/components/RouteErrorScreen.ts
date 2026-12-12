import type { Html } from 'effect/ui/html';

import { Button, Icon, icons, tw } from '@repo/ui';

export const routeErrorMessage =
  'Un error inesperado interrumpió esta página. Inténtalo de nuevo o recarga la página si el problema continúa.';

const cls = {
  main: tw`fixed inset-0 z-50 grid min-h-dvh place-items-center overflow-hidden bg-background px-6 text-foreground`,
  glow: tw`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,hsl(var(--destructive)/0.12),transparent_28%),radial-gradient(circle_at_20%_84%,hsl(var(--primary)/0.12),transparent_26%)]`,
  ring: tw`pointer-events-none absolute top-1/2 left-1/2 h-136 w-136 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-border/70`,
  card: tw`relative flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-border/70 bg-card/90 px-7 py-9 text-center shadow-2xl shadow-black/10 backdrop-blur-xl sm:px-10 sm:py-11`,
  icon: tw`relative grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive ring-8 ring-destructive/5`,
  details: tw`w-full rounded-2xl bg-muted/50 px-4 py-3 text-left text-xs text-muted-foreground`,
  pre: tw`mt-3 max-h-36 overflow-auto wrap-break-word whitespace-pre-wrap`,
};

/** Full-screen fallback for a failed page; `onRetry` remounts it. */
export const RouteErrorScreen = <M>(
  h: Html.H<M>,
  options: {
    readonly onRetry: M;
    readonly message?: string | undefined;
    readonly debugMessage?: string | undefined;
  }
) => {
  const showsDebug = import.meta.env.DEV && Boolean(options.debugMessage);

  return h.main.class(cls.main).children(
    h.div.class(cls.glow),
    h.div.class(cls.ring),
    h.section
      .class(cls.card)
      .attr('aria-labelledby', 'default-route-error-title')
      .children(
        h.div
          .class(cls.icon)
          .children(
            Icon(h, icons.CircleAlert, { class: tw`size-9`, strokeWidth: 1.8 })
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
        showsDebug &&
          h.details
            .class(cls.details)
            .children(
              h.summary
                .class('cursor-pointer font-medium')
                .children('Detalles para desarrollo'),
              h.pre.class(cls.pre).children(options.debugMessage)
            )
      )
  );
};

export const NotFoundScreen = <M>(h: Html.H<M>) => h.p('Not Found');
