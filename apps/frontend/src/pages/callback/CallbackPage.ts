import { AppRoute, NavigateToHref } from '#routes';
import { Effect, Predicate, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { GlobalSpinner } from '@repo/ui';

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

/** Reads and clears the stored `returnTo`, preferring WorkOS's echoed `state`. */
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

const leave = (returnTo: string | null, session: SessionState) => {
  const isUnsettled = Predicate.isNull(returnTo) || isSessionLoading(session);
  if (isUnsettled) return [];

  const href = isSessionAuthenticated(session)
    ? returnTo
    : AppRoute.SignIn.href({ search: { returnTo } });
  return [NavigateToHref.make({ href, replace: true }).pipe(Command.asNoop)];
};

/** `/callback`: waits for AuthKit's code exchange, then lands on `returnTo` or `/signin`. */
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
      ResolveReturnTo.make($.props)
    ),
  update: {
    ResolvedReturnTo: ($, { returnTo }) =>
      $.evolve({ returnTo }).run(...leave(returnTo, $.model.session)),
    ChangedSession: ($, { session }) =>
      $.evolve({ session }).run(...leave($.model.returnTo, session)),
  },
  subscriptions: () => [
    Session.subscription((session) =>
      CallbackPageMessage.ChangedSession({ session })
    ),
  ],
  view: (h) =>
    GlobalSpinner(h, { appName, message: 'Completando el inicio de sesión' }),
});

export const CallbackPage = CallbackPageNoDeps.pipe(
  Component.provide(NavigateToHref.layer)
);
