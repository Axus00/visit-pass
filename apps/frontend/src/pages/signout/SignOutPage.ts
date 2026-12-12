import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { GlobalSpinner } from '@repo/ui';

import { appName } from '#domain/AppName';
import { Session } from '#session/services/Session';

/** Ends the WorkOS session and returns to the same-origin `/signout-callback`. */
export class StartSignOut extends Command.Service<StartSignOut>()(
  'signout/StartSignOut'
) {
  static readonly layer = this.toLayer(
    Session.useSync(
      (session) => () =>
        session.signOut({
          returnTo: new URL('/signout-callback', window.location.origin).href,
        })
    )
  );
}

/** `/signout`: starts sign-out once per mount behind the global spinner. */
export const SignOutPageNoDeps = Html.component({
  name: 'SignOutPage',
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: ($) => $.set(null).run(StartSignOut.make()),
  update: ($) => $.model,
  view: (h) => GlobalSpinner(h, { appName, message: 'Cerrando sesión' }),
});

export const SignOutPage = SignOutPageNoDeps.pipe(
  Component.provide(StartSignOut.layer)
);
