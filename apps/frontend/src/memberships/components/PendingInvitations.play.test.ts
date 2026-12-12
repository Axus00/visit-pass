import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { TestClock } from 'effect/testing';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import * as MembershipsShared from '@repo/backend/shared/memberships';

import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';

import {
  AcceptInvitation,
  PendingInvitationsNoDeps,
  RejectInvitation,
} from './PendingInvitations.ts';

const NOW = Date.UTC(2026, 0, 15);
const DAY_MS = 24 * 60 * 60 * 1000;

const invitation = (
  id: string,
  unit: string,
  invitationExpiresAt: number
): MembershipsShared.PendingInvitation =>
  Result.getOrThrow(
    Schema.decodeUnknownResult(MembershipsShared.PendingInvitation)({
      _id: id,
      role: 'resident',
      apartment: { grouping: '3', number: '501' },
      residentialUnit: { name: unit, groupingWord: 'torre' },
      invitationExpiresAt,
    })
  );

const PendingInvitationsTest = PendingInvitationsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AcceptInvitation.layer, RejectInvitation.layer)
  )
);

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const accept = HtmlLocator.role('button', { name: 'Aceptar' });
const notMe = HtmlLocator.role('button', { name: 'No soy yo' });

layer(testLayer, { buildPerTest: true })('PendingInvitations', (it) => {
  it.effect(
    'accepts an Invitación once, with both answers disabled while it runs',
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const convex = yield* FakeConvex;
        yield* convex.hold('memberships:accept');
        const play = yield* HtmlPlay.make(PendingInvitationsTest, {
          invitations: [invitation('m_altos', 'Altos', NOW + DAY_MS)],
        });

        yield* play
          .expect(
            HtmlLocator.role('heading', {
              name: 'Te invitaron a Altos como Residente · Torre 3 · Apto 501',
            })
          )
          .toExist();
        yield* play
          .expect(HtmlLocator.role('region', { name: 'Invitaciones' }))
          .toExist();
        yield* play.click(accept);
        yield* play.expect(accept).toBeDisabled();
        yield* play.expect(notMe).toBeDisabled();

        yield* convex.release('memberships:accept');
        yield* play.expect(accept).toBeDisabled(false);
        assert.deepStrictEqual(convex.calls(), [
          { name: 'memberships:accept', args: { membershipId: 'm_altos' } },
        ]);
        assert.deepStrictEqual(convex.toasts(), [
          {
            type: 'success',
            title: 'Aceptaste la Invitación a Altos.',
            description: undefined,
          },
        ]);
      })
  );

  it.effect('explains a typed refusal in a toast', () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const convex = yield* FakeConvex;
      convex.answer(
        'memberships:accept',
        Effect.fail(new MembershipsShared.InvitationExpiredError())
      );
      const play = yield* HtmlPlay.make(PendingInvitationsTest, {
        invitations: [invitation('m_altos', 'Altos', NOW + DAY_MS)],
      });

      yield* play.click(accept);
      yield* play.expect(accept).toBeDisabled(false);
      assert.deepStrictEqual(
        convex.toasts().map(({ type, title }) => ({ type, title })),
        [
          {
            type: 'error',
            title:
              'La Invitación caducó. Pide a la administración de la unidad que la reenvíe.',
          },
        ]
      );
    })
  );

  it.effect('rejects an Invitación with "No soy yo"', () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(PendingInvitationsTest, {
        invitations: [invitation('m_altos', 'Altos', NOW + DAY_MS)],
      });

      yield* play.click(notMe);
      assert.deepStrictEqual(convex.calls(), [
        { name: 'memberships:reject', args: { membershipId: 'm_altos' } },
      ]);
      assert.deepStrictEqual(
        convex.toasts().map(({ title }) => title),
        ['Rechazaste la Invitación.']
      );
    })
  );

  it.effect(
    'shows an expired Invitación as Caducada with no way to accept it',
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const play = yield* HtmlPlay.make(PendingInvitationsTest, {
          invitations: [invitation('m_altos', 'Altos', NOW)],
        });

        yield* play.expect(Locator.text('Caducada')).toExist();
        yield* play
          .expect(
            Locator.text(
              'Pide a la administración de la unidad que reenvíe esta Invitación.'
            )
          )
          .toExist();
        yield* play.expect(accept).toBeAbsent();
        yield* play.expect(notMe).toExist();
      })
  );

  it.effect(
    'turns an Invitación into Caducada when its date passes while open',
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const play = yield* HtmlPlay.make(PendingInvitationsTest, {
          invitations: [invitation('m_altos', 'Altos', NOW + 30_000)],
        });

        yield* play.expect(Locator.text('Invitación pendiente')).toExist();
        yield* play.expect(accept).toExist();

        yield* TestClock.adjust('1 minute');
        yield* play.expect(Locator.text('Caducada')).toExist();
        yield* play.expect(accept).toBeAbsent();
      })
  );
});
