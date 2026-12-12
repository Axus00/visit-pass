import { AppRoute, NavigateToHref } from '#routes';
import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { Command, Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { GlobalSpinner } from '@repo/ui/effect';

import { appName } from '#domain/AppName';
import {
  callbackStateReturnTo,
  postLoginReturnToKey,
  resolveCallbackReturnTo,
} from '#domain/ReturnTo';
import {
  SessionState,
  initialSessionState,
  isSessionAuthenticated,
  isSessionLoading,
} from '#domain/Session';
import { Session } from '#session/services/Session';

export const CallbackPageMessage = UiSchema.TaggedEnum({
  ResolvedReturnTo: { returnTo: Schema.String },
  ChangedSession: { session: SessionState },
});

/**
 * Reads and clears the `returnTo` the sign-in tab stored, and picks where to
 * land: the callback `state`, then the stored copy, then `/app`.
 */
export const consumeCallbackReturnTo = (state: string | undefined): string => {
  const storedReturnTo = sessionStorage.getItem(postLoginReturnToKey);
  sessionStorage.removeItem(postLoginReturnToKey);
  return resolveCallbackReturnTo({
    stateReturnTo: callbackStateReturnTo(state),
    storedReturnTo,
  });
};

const ResolveReturnTo = Command.make(
  'callback/ResolveReturnTo',
  { args: { state: Schema.optional(Schema.String) } },
  ({ state }) =>
    Effect.sync(() =>
      CallbackPageMessage.ResolvedReturnTo({
        returnTo: consumeCallbackReturnTo(state),
      })
    )
);

/** Navigates once both the target and the session are settled. */
const leave = (returnTo: string | null, session: SessionState) => {
  const isUnsettled = Predicate.isNull(returnTo) || isSessionLoading(session);
  if (isUnsettled) return [];

  const href = isSessionAuthenticated(session)
    ? returnTo
    : AppRoute.SignIn.href({ search: { returnTo } });
  return [NavigateToHref.make({ href, replace: true }).pipe(Command.asNoop)];
};

/**
 * `/callback`: AuthKit finishes the code exchange on its own. Signed in, the
 * page goes to the resolved `returnTo`; otherwise back to `/signin` with it.
 */
export const CallbackPageNoDeps = Html.component({
  name: 'CallbackPage',
  props: Schema.Struct({ state: Schema.optional(Schema.String) }),
  model: Schema.Struct({
    returnTo: Schema.NullOr(Schema.String),
    session: SessionState,
  }),
  message: CallbackPageMessage,
}).make({
  init: ($) =>
    $.set({ returnTo: null, session: initialSessionState }).run(
      ResolveReturnTo.make(
        Predicate.isUndefined($.props.state) ? {} : { state: $.props.state }
      )
    ),
  update: {
    ResolvedReturnTo: ($, { returnTo }) =>
      $.evolve({ returnTo }).run(...leave(returnTo, $.model.session)),
    ChangedSession: ($, { session }) =>
      $.evolve({ session }).run(...leave($.model.returnTo, session)),
  },
  subscriptions: () => [
    Subscription.make(
      'session',
      Stream.map(Session.stateChanges, (session) =>
        CallbackPageMessage.ChangedSession({ session })
      )
    ),
  ],
  view: (h) =>
    GlobalSpinner(h, { appName, message: 'Completando el inicio de sesión' }),
});

export const CallbackPage = CallbackPageNoDeps.pipe(
  Component.provide(NavigateToHref.layer)
);
