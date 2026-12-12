import { AppNavigation, AppRoute } from '#routes';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { Command, Component, Router, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { ButtonLink, GlobalSpinner, Icon, icons } from '@repo/ui/effect';

import { appName } from '#domain/AppName';
import { WorkOSState } from '#domain/Session';
import { Session } from '#session/services/Session';

export const SignOutCallbackPageMessage = UiSchema.TaggedEnum({
  ChangedWorkOS: { workos: WorkOSState },
});

/**
 * `/signout-callback`: leaves for `/` only once AuthKit reports no user.
 * Convex auth is not authoritative here: a token or backend failure can read
 * as signed out while the WorkOS session is still active.
 */
export const SignOutCallbackPageNoDeps = Html.component({
  name: 'SignOutCallbackPage',
  model: Schema.Struct({ workos: WorkOSState, hasLeft: Schema.Boolean }),
  message: SignOutCallbackPageMessage,
}).make({
  init: () => ({ workos: WorkOSState.Loading(), hasLeft: false }),
  update: {
    ChangedWorkOS: ($, { workos }) => {
      const isSignedOut = workos._tag === 'SignedOut';
      if (!isSignedOut || $.model.hasLeft) return $.evolve({ workos });

      return $.set({ workos, hasLeft: true }).run(
        AppNavigation.Landing.replace().pipe(Command.asNoop)
      );
    },
  },
  subscriptions: () => [
    Subscription.make(
      'session',
      Stream.map(Session.stateChanges, (session) =>
        SignOutCallbackPageMessage.ChangedWorkOS({ workos: session.workos })
      )
    ),
  ],
  view: (h, model) => {
    if (model.workos._tag !== 'SignedIn')
      return GlobalSpinner(h, { appName, message: 'Cerrando sesión' });

    return h.main
      .class(
        'fixed inset-0 z-50 grid min-h-dvh place-items-center overflow-hidden bg-background px-6 text-foreground'
      )
      .children(
        h.div.class(
          'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,hsl(var(--destructive)/0.12),transparent_28%),radial-gradient(circle_at_20%_84%,hsl(var(--primary)/0.12),transparent_26%)]'
        ),
        h.section
          .class(
            'relative flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-border/70 bg-card/90 px-7 py-9 text-center shadow-2xl shadow-black/10 backdrop-blur-xl sm:px-10 sm:py-11'
          )
          .attr('aria-labelledby', 'sign-out-failed-title')
          .children(
            h.div
              .class(
                'grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive ring-8 ring-destructive/5'
              )
              .children(
                Icon(h, icons.CircleAlert, {
                  class: 'size-9',
                  strokeWidth: 1.8,
                })
              ),
            h.div
              .class('space-y-3')
              .children(
                h.h1
                  .id('sign-out-failed-title')
                  .class('text-lg tracking-tight')
                  .children('No se pudo cerrar la sesión'),
                h.p
                  .class('leading-6 text-balance text-muted-foreground')
                  .children(
                    'Tu sesión sigue activa. Intenta cerrarla de nuevo antes de salir.'
                  )
              ),
            ButtonLink(h, {
              href: AppRoute.SignOut.href(),
              variant: 'default',
              size: 'lg',
            }).children(Icon(h, icons.RefreshCw), 'Volver a cerrar sesión')
          )
      );
  },
});

export const SignOutCallbackPage = SignOutCallbackPageNoDeps.pipe(
  Component.provide(Router.Replace.layer)
);
