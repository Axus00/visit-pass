import { AppRoute, NavigateToHref } from '#routes';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { Command, Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { ButtonLink, GlobalSpinner, Icon, icons } from '@repo/ui/effect';

import { appName } from '#domain/AppName';
import { postLoginReturnToKey } from '#domain/ReturnTo';
import {
  SessionState,
  initialSessionState,
  isSessionAuthenticated,
  isSessionLoading,
} from '#domain/Session';

import { Session } from '../services/Session.ts';

export const HostedAuthMode = Schema.Literals(['signIn', 'signUp']);
export type HostedAuthMode = typeof HostedAuthMode.Type;

export const HostedAuthRedirectMessage = UiSchema.TaggedEnum({
  ChangedSession: { session: SessionState },
});

/**
 * Stores `returnTo` for `/callback`, then opens AuthKit's hosted page, which
 * WorkOS answers at `/callback`.
 */
export class OpenHostedAuth extends Command.Service<OpenHostedAuth>()(
  'session/OpenHostedAuth',
  { args: { mode: HostedAuthMode, returnTo: Schema.String } }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Session,
      (session) =>
        ({ mode, returnTo }) =>
          Effect.sync(() =>
            sessionStorage.setItem(postLoginReturnToKey, returnTo)
          ).pipe(
            Effect.andThen(
              mode === 'signIn'
                ? session.signIn({ returnTo })
                : session.signUp({ returnTo })
            )
          )
    )
  );
}

/** The public auth layout's header: the brand, linking home. */
const AuthNavigation = <M>(h: Html.H<M>) =>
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
            class: '-ml-2 gap-2 text-lg font-semibold tracking-tight',
          }).children(
            Icon(h, icons.ShieldCheck, { class: 'size-5 text-primary' }),
            appName
          )
        )
    );

/**
 * `/signin` and `/signup`: once the session settles, a signed-in visitor goes
 * to `returnTo`, and anyone else is sent to AuthKit's hosted page once.
 * `returnTo` must already be safe.
 */
export const HostedAuthRedirectNoDeps = Html.component({
  name: 'HostedAuthRedirect',
  props: Schema.Struct({
    mode: HostedAuthMode,
    returnTo: Schema.String,
  }),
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

      return $.set({ session, opened: true }).run(
        OpenHostedAuth.make({ mode: $.props.mode, returnTo: $.props.returnTo })
      );
    },
  },
  subscriptions: () => [
    Subscription.make(
      'session',
      Stream.map(Session.stateChanges, (session) =>
        HostedAuthRedirectMessage.ChangedSession({ session })
      )
    ),
  ],
  view: (h, model) => {
    if (isSessionAuthenticated(model.session))
      return GlobalSpinner(h, { appName, message: 'Preparando tu espacio' });

    const handOffMessage =
      h.props.mode === 'signIn'
        ? 'Te estamos llevando al inicio de sesión'
        : 'Preparando la creación de tu cuenta';

    return h.div.class('min-h-screen bg-background text-foreground').children(
      AuthNavigation(h),
      h.main.class('mx-auto max-w-5xl px-6 py-10').children(
        GlobalSpinner(h, {
          appName,
          message: isSessionLoading(model.session)
            ? 'Preparando tu espacio'
            : handOffMessage,
        })
      )
    );
  },
});

export const HostedAuthRedirect = HostedAuthRedirectNoDeps.pipe(
  Component.provide([OpenHostedAuth.layer, NavigateToHref.layer])
);
