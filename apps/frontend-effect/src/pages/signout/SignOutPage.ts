import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { Command, Component } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { GlobalSpinner } from '@repo/ui/effect';

import { appName } from '#domain/AppName';
import { Session } from '#session/services/Session';

/**
 * Ends the WorkOS session and returns to `/signout-callback`, an absolute URL
 * that must match a sign-out URI configured in WorkOS.
 */
export class StartSignOut extends Command.Service<StartSignOut>()(
  'signout/StartSignOut'
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Session,
      (session) => () =>
        session.signOut({
          returnTo: new URL('/signout-callback', window.location.origin).href,
        })
    )
  );
}

/**
 * `/signout`: the root's gate guarantees a session here. Sign-out starts once
 * per mount; AuthKit removes the local session before it navigates away.
 */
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
