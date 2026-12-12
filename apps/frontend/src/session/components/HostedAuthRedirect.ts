import { AppRoute, NavigateToHref } from '#routes';
import { Effect, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { ButtonLink, GlobalSpinner, Icon, icons, tw } from '@repo/ui';

import { appName } from '#domain/AppName';
import { postLoginReturnToKey } from '#domain/ReturnTo';
import {
  SessionState,
  initialSessionState,
  isSessionAuthenticated,
  isSessionLoading,
} from '#domain/Session';
import { Session } from '#session/services/Session';

export const HostedAuthMode = Schema.Literals(['signIn', 'signUp']);
export type HostedAuthMode = typeof HostedAuthMode.Type;

export const HostedAuthRedirectMessage = UiSchema.TaggedEnum({
  ChangedSession: { session: SessionState },
});

/** Stores `returnTo` for `/callback` and opens AuthKit's hosted auth page. */
export class OpenHostedAuth extends Command.Service<OpenHostedAuth>()(
  'session/OpenHostedAuth',
  { args: { mode: HostedAuthMode, returnTo: Schema.String } }
) {
  static readonly layer = this.toLayer(
    Session.useSync(
      (session) =>
        ({ mode, returnTo }) =>
          Effect.sync(() =>
            sessionStorage.setItem(postLoginReturnToKey, returnTo)
          ).pipe(Effect.andThen(session[mode]({ returnTo })))
    )
  );
}

/** `/signin` and `/signup`: sends signed-in visitors to `returnTo`, others to AuthKit once. */
export const HostedAuthRedirectNoDeps = Html.component({
  name: 'HostedAuthRedirect',
  props: Schema.Struct({ mode: HostedAuthMode, returnTo: Schema.String }),
  model: Schema.Struct({ session: SessionState, opened: Schema.Boolean }),
  message: HostedAuthRedirectMessage,
}).make({
  init: () => ({ session: initialSessionState, opened: false }),
  update: {
    ChangedSession: ($, { session }) => {
      if (isSessionLoading(session)) return $.evolve({ session });
      if (isSessionAuthenticated(session))
        return $.evolve({ session }).run(
          NavigateToHref.make({ href: $.props.returnTo, replace: true }).pipe(
            Command.asNoop
          )
        );
      if ($.model.opened) return $.evolve({ session });

      return $.set({ session, opened: true }).run(OpenHostedAuth.make($.props));
    },
  },
  subscriptions: () => [
    Session.subscription((session) =>
      HostedAuthRedirectMessage.ChangedSession({ session })
    ),
  ],
  view: (h, model) => {
    if (isSessionAuthenticated(model.session))
      return GlobalSpinner(h, { appName, message: 'Preparando tu espacio' });

    const message = isSessionLoading(model.session)
      ? 'Preparando tu espacio'
      : h.props.mode === 'signIn'
        ? 'Te estamos llevando al inicio de sesión'
        : 'Preparando la creación de tu cuenta';

    return h.div.class('min-h-screen bg-background text-foreground').children(
      h.header
        .class(
          'border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60'
        )
        .children(
          h.div
            .class(
              'container mx-auto flex items-center justify-between gap-6 px-6 py-3.5'
            )
            .children(
              ButtonLink(h, {
                href: AppRoute.Landing.href(),
                variant: 'ghost',
                class: tw`-ml-2 gap-2 text-lg font-semibold tracking-tight`,
              }).children(
                Icon(h, icons.ShieldCheck, { class: tw`size-5 text-primary` }),
                appName
              )
            )
        ),
      h.main
        .class('mx-auto max-w-5xl px-6 py-10')
        .children(GlobalSpinner(h, { appName, message }))
    );
  },
});

export const HostedAuthRedirect = HostedAuthRedirectNoDeps.pipe(
  Component.provide([OpenHostedAuth.layer, NavigateToHref.layer])
);
