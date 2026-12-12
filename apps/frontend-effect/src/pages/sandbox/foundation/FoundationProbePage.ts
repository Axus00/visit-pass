import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import refs from '@repo/backend/refs';
import { Button } from '@repo/ui/effect';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import {
  SessionState,
  initialSessionState,
  sessionKey,
  sessionOrganizationId,
  sessionUser,
} from '#domain/Session';
import { MyAccess } from '#memberships/queries/MyAccess';
import * as Confect from '#session/services/Confect';
import { Session } from '#session/services/Session';

export const FoundationProbeMessage = UiSchema.TaggedEnum({
  ChangedSession: { session: SessionState },
  ClickedEnterUnit: { residentialUnitId: Schema.String },
  SettledEnterUnit: { outcome: Schema.String },
  ClickedProbeMutation: {},
  SettledProbeMutation: { outcome: Schema.String },
});

const describeFailure = (error: unknown): string =>
  Predicate.hasProperty(error, '_tag') && Predicate.isString(error._tag)
    ? `typed-failure:${error._tag}`
    : 'untyped-failure';

/**
 * Syncs WorkOS with the caller's Membresías in the unit, then switches the
 * session to its Organization, as "Entrar" does. Reports the outcome as text.
 */
export class EnterUnit extends Command.Service<EnterUnit>()(
  'sandbox/EnterUnit',
  {
    args: { residentialUnitId: Schema.String },
    success: FoundationProbeMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const session = yield* Session;
      const client = yield* WebSocketClient.WebSocketClient;
      return ({ residentialUnitId }) =>
        Confect.action(refs.public.memberships.ensureUnitAccess, {
          residentialUnitId: residentialUnitId as never,
        }).pipe(
          Effect.flatMap((organizationId) =>
            session.switchToOrganization(organizationId)
          ),
          Effect.match({
            onFailure: (error) =>
              FoundationProbeMessage.SettledEnterUnit({
                outcome: describeFailure(error),
              }),
            onSuccess: () =>
              FoundationProbeMessage.SettledEnterUnit({ outcome: 'switched' }),
          }),
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/**
 * Creates an Apartamento that already exists, which every Rol is refused:
 * `DuplicateApartmentError` for the Administrador, `RoleRequiredError` for
 * the others. Proves a typed mutation failure reaches the view as data.
 */
export class ProbeMutation extends Command.Service<ProbeMutation>()(
  'sandbox/ProbeMutation',
  {
    args: {
      grouping: Schema.NullOr(Schema.String),
      number: Schema.String,
    },
    success: FoundationProbeMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      return (label) =>
        Confect.mutation(refs.public.apartments.create, label).pipe(
          Effect.match({
            onFailure: (error) =>
              FoundationProbeMessage.SettledProbeMutation({
                outcome: describeFailure(error),
              }),
            onSuccess: () =>
              FoundationProbeMessage.SettledProbeMutation({
                outcome: 'created',
              }),
          }),
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

const describeLive = <A, E>(
  result: AsyncResult.AsyncResult<Result.Result<A, E>, never>,
  describe: (value: A) => string
): string => {
  if (AsyncResult.isInitial(result)) return 'loading';
  if (AsyncResult.isFailure(result)) return 'defect';
  return Result.match(result.value, {
    onSuccess: describe,
    onFailure: describeFailure,
  });
};

/**
 * `/sandbox/foundation`, development only: the Effect UI foundation's probe.
 * It shows the session, the live `myAccess` and `apartments.list` queries,
 * enters a unit (ensureUnitAccess, then the Organization switch) and runs a
 * mutation that fails with a typed error. Every line has a `data-probe`
 * attribute for the live smoke test.
 */
export const FoundationProbePageNoDeps = Html.component({
  name: 'FoundationProbePage',
  model: Schema.Struct({
    session: SessionState,
    enterOutcome: Schema.String,
    mutationOutcome: Schema.String,
  }),
  message: FoundationProbeMessage,
  queries: {
    access: { query: MyAccess, args: () => ({}) },
    apartments: {
      query: ApartmentList,
      // Unit-scoped: only with an active Organization.
      args: ({ model }) =>
        Predicate.isNull(sessionOrganizationId(model.session)) ? undefined : {},
    },
  },
}).make({
  init: () => ({
    session: initialSessionState,
    enterOutcome: 'idle',
    mutationOutcome: 'idle',
  }),
  update: {
    ChangedSession: ($, { session }) => $.evolve({ session }),
    ClickedEnterUnit: ($, { residentialUnitId }) =>
      $.evolve({ enterOutcome: 'pending' }).run(
        EnterUnit.make({ residentialUnitId })
      ),
    SettledEnterUnit: ($, { outcome }) => $.evolve({ enterOutcome: outcome }),
    ClickedProbeMutation: ($) => {
      const apartments = $.queries.apartments;
      const first =
        AsyncResult.isSuccess(apartments) && Result.isSuccess(apartments.value)
          ? apartments.value.success[0]
          : undefined;
      if (Predicate.isUndefined(first))
        return $.evolve({ mutationOutcome: 'no-apartment' });

      return $.evolve({ mutationOutcome: 'pending' }).run(
        ProbeMutation.make({ grouping: first.grouping, number: first.number })
      );
    },
    SettledProbeMutation: ($, { outcome }) =>
      $.evolve({ mutationOutcome: outcome }),
  },
  subscriptions: () => [
    Subscription.make(
      'session',
      Stream.map(Session.stateChanges, (session) =>
        FoundationProbeMessage.ChangedSession({ session })
      )
    ),
  ],
  view: (h, model) => {
    const user = sessionUser(model.session);
    const access = h.queries.access;
    const units =
      AsyncResult.isSuccess(access) &&
      Result.isSuccess(access.value) &&
      Predicate.isNotNull(access.value.success)
        ? access.value.success.units
        : [];
    const line = (probe: string, text: string) =>
      h.p.attr('data-probe', probe).children(text);

    return h.main
      .class('mx-auto flex max-w-3xl flex-col gap-4 p-6 font-mono text-sm')
      .children(
        h.h1.class('text-lg font-semibold').children('Foundation probe'),
        line('user', `user:${user?.email ?? 'none'}`),
        line(
          'organization',
          `organization:${sessionOrganizationId(model.session) ?? 'none'}`
        ),
        line(
          'session-key',
          `session-key:${sessionKey(model.session) ?? 'none'}`
        ),
        line('convex', `convex:${String(model.session.convexAuthenticated)}`),
        line(
          'access',
          describeLive(access, (value) =>
            Predicate.isNull(value)
              ? 'syncing'
              : `units:${value.units.length} invitations:${value.pendingInvitations.length}`
          )
        ),
        h.ul.children(
          units.map(({ residentialUnit }) =>
            h.li.key(residentialUnit._id).children(
              Button(h, { variant: 'outline', size: 'sm' })
                .attrs({
                  'data-probe-unit': residentialUnit.externalOrganizationId,
                })
                .on(
                  'click',
                  FoundationProbeMessage.ClickedEnterUnit({
                    residentialUnitId: residentialUnit._id,
                  })
                )
                .children(`Entrar ${residentialUnit.name}`)
            )
          )
        ),
        line('enter', `enter:${model.enterOutcome}`),
        line(
          'apartments',
          AsyncResult.isInitial(h.queries.apartments) &&
            !h.queries.apartments.waiting &&
            Predicate.isNull(sessionOrganizationId(model.session))
            ? 'apartments:disabled'
            : describeLive(
                h.queries.apartments,
                (value) => `apartments:${value.length}`
              )
        ),
        Button(h, { variant: 'secondary', size: 'sm' })
          .attr('data-probe', 'mutation-button')
          .on('click', FoundationProbeMessage.ClickedProbeMutation())
          .children('Probar mutación'),
        line('mutation', `mutation:${model.mutationOutcome}`)
      );
  },
});

export const FoundationProbePage = FoundationProbePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      MyAccess.layer,
      ApartmentList.layer,
      EnterUnit.layer,
      ProbeMutation.layer
    )
  )
);
