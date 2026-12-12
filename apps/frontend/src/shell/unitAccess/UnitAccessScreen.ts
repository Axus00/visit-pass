import { Predicate, Result, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema, type View } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import { Icon, Skeleton, icons } from '@repo/ui';

import { EmptyState } from '#common/components/PageParts';
import { SessionUser } from '#domain/Session';
import {
  type MyAccess as MyAccessValue,
  formatUnitAccessError,
} from '#domain/UnitAccess';
import { PendingInvitations } from '#memberships/components/PendingInvitations';
import { MyAccess } from '#memberships/queries/MyAccess';
import { UnitWorkspace } from '#shell/workspace/UnitWorkspace';

import { AccessHub, UnitChooser } from './AccessHub.ts';
import { EnterUnit } from './EnterUnit.ts';

const ResidentialUnitId = Id('residentialUnits');

const autoEnterUnitIdOf = (
  access: MyAccessValue,
  organizationId: string | null
) => {
  const hasActive = access.units.some(
    ({ residentialUnit }) =>
      residentialUnit.externalOrganizationId === organizationId
  );
  return !hasActive && access.units.length === 1
    ? access.units[0]?.residentialUnit._id
    : undefined;
};

export const UnitAccessMessage = UiSchema.TaggedEnum({
  ChangedAccess: {},
  ClickedEnterUnit: { residentialUnitId: ResidentialUnitId },
  SettledEnterUnit: {},
});
type UnitAccessMessage = typeof UnitAccessMessage.Type;

const enter = (residentialUnitId: typeof ResidentialUnitId.Type) =>
  EnterUnit.make({ residentialUnitId, thenOpenApp: false }).pipe(
    Command.map(() => UnitAccessMessage.SettledEnterUnit())
  );

/**
 * `/app`: loads `MyAccess`, answers pending Invitaciones, auto-enters a lone
 * unit once, or renders the chooser / active `UnitWorkspace`.
 */
export const UnitAccessScreenNoDeps = Html.component({
  name: 'UnitAccessScreen',
  props: Schema.Struct({
    organizationId: Schema.NullOr(Schema.String),
    user: SessionUser,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({
    enteringUnitId: Schema.NullOr(ResidentialUnitId),
    /** Prevents looping if auto-entering the lone unit fails. */
    hasAutoEntered: Schema.Boolean,
  }),
  message: UnitAccessMessage,
  queries: {
    access: {
      query: MyAccess,
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result) &&
        Predicate.isNotNull(Result.getOrNull(result.value))
          ? UnitAccessMessage.ChangedAccess()
          : undefined,
    },
  },
}).make({
  init: () => ({ enteringUnitId: null, hasAutoEntered: false }),
  onPropsChange: () => UnitAccessMessage.ChangedAccess(),
  update: {
    ChangedAccess: ($) => {
      const access = AsyncResult.isSuccess($.queries.access)
        ? Result.getOrNull($.queries.access.value)
        : null;
      if (Predicate.isNull(access)) return $.model;

      const unitId = autoEnterUnitIdOf(access, $.props.organizationId);
      const mustAutoEnter =
        Predicate.isNotUndefined(unitId) &&
        !$.model.hasAutoEntered &&
        Predicate.isNull($.model.enteringUnitId);
      if (!mustAutoEnter) return $.model;

      return $.evolve({ enteringUnitId: unitId, hasAutoEntered: true }).run(
        enter(unitId)
      );
    },
    ClickedEnterUnit: ($, { residentialUnitId }) =>
      Predicate.isNotNull($.model.enteringUnitId)
        ? $.model
        : $.evolve({ enteringUnitId: residentialUnitId }).run(
            enter(residentialUnitId)
          ),
    SettledEnterUnit: ($) => $.evolve({ enteringUnitId: null }),
  },
  view: (h, model) => {
    const { access } = h.queries;
    const { organizationId, user, mobile } = h.props;
    const hub = <
      C extends View.Children<UnitAccessMessage>,
      D extends View.Children<UnitAccessMessage> = [],
    >(
      children: C,
      title?: string,
      description?: D
    ) => AccessHub(h, { user, title, description, children });

    if (!AsyncResult.isSuccess(access))
      return hub([
        h.div
          .class('grid gap-4 sm:grid-cols-2')
          .attr('aria-busy', 'true')
          .children(
            Skeleton(h, { class: 'h-28' }),
            Skeleton(h, { class: 'h-28' })
          ),
      ]);

    if (Result.isFailure(access.value))
      return hub([
        h.div.attr('role', 'alert').children(
          EmptyState(h, {
            icon: icons.TriangleAlert,
            title: 'No pudimos consultar tus accesos',
            description: formatUnitAccessError(access.value.failure),
          })
        ),
      ]);

    const value = access.value.success;
    if (Predicate.isNull(value))
      return hub([
        h.p
          .class('flex items-center gap-2 text-sm text-muted-foreground')
          .attr('role', 'status')
          .children(
            Icon(h, icons.LoaderCircle, { class: 'size-4 animate-spin' }),
            'Sincronizando tu cuenta…'
          ),
      ]);

    const activeUnit = value.units.find(
      ({ residentialUnit }) =>
        residentialUnit.externalOrganizationId === organizationId
    );
    if (Predicate.isNotUndefined(activeUnit))
      return UnitWorkspace(h, {
        key: activeUnit.residentialUnit._id,
        props: {
          access: value,
          unitId: activeUnit.residentialUnit._id,
          mobile,
          user,
        },
      });

    const hasInvitations = value.pendingInvitations.length > 0;
    const invitations =
      hasInvitations &&
      PendingInvitations(h, {
        key: 'invitations',
        props: { invitations: value.pendingInvitations },
      });

    if (value.units.length === 0)
      return hub(
        [
          invitations ||
            EmptyState(h, {
              icon: icons.MailQuestion,
              title: 'Sin Unidades residenciales',
              description:
                'Inicia sesión con el correo con el que te invitaron o pide una Invitación a la administración de tu Unidad residencial.',
            }),
        ],
        hasInvitations ? 'Tus Invitaciones' : 'Tu acceso',
        [
          'Iniciaste sesión como ',
          h.span
            .class('font-medium break-all text-foreground')
            .children(value.email),
          '.',
        ]
      );

    return hub(
      [
        invitations,
        UnitChooser(h, {
          units: value.units,
          enteringUnitId: model.enteringUnitId,
          onEnterUnit: (unit) =>
            UnitAccessMessage.ClickedEnterUnit({ residentialUnitId: unit._id }),
        }),
      ],
      'Tus Unidades residenciales',
      ['Elige la Unidad residencial a la que quieres entrar.']
    );
  },
});

export const UnitAccessScreen = UnitAccessScreenNoDeps.pipe(
  Component.provide([MyAccess.layer, EnterUnit.layer])
);
