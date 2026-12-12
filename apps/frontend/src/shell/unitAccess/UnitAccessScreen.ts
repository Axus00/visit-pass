import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import * as MembershipsShared from '@repo/backend/shared/memberships';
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

const UnitAccessProps = Schema.Struct({
  access: MembershipsShared.MyAccess,
  /** The session's active Organization, from the WorkOS token. */
  organizationId: Schema.NullOr(Schema.String),
  user: SessionUser,
  mobile: Schema.Boolean,
});
type UnitAccessProps = typeof UnitAccessProps.Type;

/**
 * The unit to enter without asking: the only one, when the session is in
 * none of the person's units.
 */
const autoEnterUnitIdOf = ({ access, organizationId }: UnitAccessProps) => {
  const hasActiveUnit = access.units.some(
    ({ residentialUnit }) =>
      residentialUnit.externalOrganizationId === organizationId
  );
  const hasSingleUnit = access.units.length === 1;
  return !hasActiveUnit && hasSingleUnit
    ? access.units[0]?.residentialUnit._id
    : undefined;
};

export const UnitAccessMessage = UiSchema.TaggedEnum({
  ChangedAccess: {},
  ClickedEnterUnit: { residentialUnitId: ResidentialUnitId },
  SettledEnterUnit: {},
});

const UnitAccessModel = Schema.Struct({
  enteringUnitId: Schema.NullOr(ResidentialUnitId),
  /** Set once the single unit was entered unasked: a failed entry falls back to the chooser instead of looping. */
  hasAutoEntered: Schema.Boolean,
});

const enter = (residentialUnitId: typeof ResidentialUnitId.Type) =>
  EnterUnit.make({ residentialUnitId, thenOpenApp: false }).pipe(
    Command.map(() => UnitAccessMessage.SettledEnterUnit())
  );

/**
 * What `/app` shows once the person's access has loaded:
 *
 * - No units: their pending Invitaciones, or "Sin Unidades residenciales".
 * - Units, none active: the chooser. With a single unit, it is entered
 *   once without asking.
 * - The active unit (the token's Organization): its workspace.
 */
export const UnitAccess = Html.component({
  name: 'UnitAccess',
  props: UnitAccessProps,
  model: UnitAccessModel,
  message: UnitAccessMessage,
}).make({
  init: ($) => {
    const autoEnterUnitId = autoEnterUnitIdOf($.props);
    if (Predicate.isUndefined(autoEnterUnitId))
      return { enteringUnitId: null, hasAutoEntered: false };

    return $.set({
      enteringUnitId: autoEnterUnitId,
      hasAutoEntered: true,
    }).run(enter(autoEnterUnitId));
  },
  onPropsChange: () => UnitAccessMessage.ChangedAccess(),
  update: {
    ChangedAccess: ($) => {
      const autoEnterUnitId = autoEnterUnitIdOf($.props);
      const mustAutoEnter =
        Predicate.isNotUndefined(autoEnterUnitId) &&
        !$.model.hasAutoEntered &&
        Predicate.isNull($.model.enteringUnitId);
      if (!mustAutoEnter) return $.model;

      return $.evolve({
        enteringUnitId: autoEnterUnitId,
        hasAutoEntered: true,
      }).run(enter(autoEnterUnitId));
    },
    ClickedEnterUnit: ($, { residentialUnitId }) => {
      if (Predicate.isNotNull($.model.enteringUnitId)) return $.model;

      return $.evolve({ enteringUnitId: residentialUnitId }).run(
        enter(residentialUnitId)
      );
    },
    SettledEnterUnit: ($) => $.evolve({ enteringUnitId: null }),
  },
  view: (h, model) => {
    const { access, organizationId, user } = h.props;
    const activeUnit = access.units.find(
      ({ residentialUnit }) =>
        residentialUnit.externalOrganizationId === organizationId
    );
    const hasInvitations = access.pendingInvitations.length > 0;
    const invitations = hasInvitations
      ? PendingInvitations(h, {
          key: 'invitations',
          props: { invitations: access.pendingInvitations },
        })
      : null;

    if (access.units.length === 0)
      return AccessHub(h, {
        user,
        title: hasInvitations ? 'Tus Invitaciones' : 'Tu acceso',
        description: [
          'Iniciaste sesión como ',
          h.span
            .class('font-medium break-all text-foreground')
            .children(access.email),
          '.',
        ],
        children: [
          invitations ??
            EmptyState(h, {
              icon: icons.MailQuestion,
              title: 'Sin Unidades residenciales',
              description:
                'Inicia sesión con el correo con el que te invitaron o pide una Invitación a la administración de tu Unidad residencial.',
            }),
        ],
      });

    if (Predicate.isUndefined(activeUnit))
      return AccessHub(h, {
        user,
        title: 'Tus Unidades residenciales',
        description: ['Elige la Unidad residencial a la que quieres entrar.'],
        children: [
          invitations,
          UnitChooser(h, {
            units: access.units,
            enteringUnitId: model.enteringUnitId,
            onEnterUnit: (unit) =>
              UnitAccessMessage.ClickedEnterUnit({
                residentialUnitId: unit._id,
              }),
          }),
        ],
      });

    return UnitWorkspace(h, {
      key: activeUnit.residentialUnit._id,
      props: {
        access,
        unitId: activeUnit.residentialUnit._id,
        mobile: h.props.mobile,
        user,
      },
    });
  },
});

/**
 * `/app`: answers Invitaciones, picks the active Unidad residencial and shows
 * what the signed-in person can do there. A typed refusal shows "No pudimos
 * consultar tus accesos"; `null` means the WorkOS webhook has not synced the
 * person yet.
 */
export const UnitAccessScreenNoDeps = Html.component({
  name: 'UnitAccessScreen',
  props: Schema.Struct({
    organizationId: Schema.NullOr(Schema.String),
    user: SessionUser,
    mobile: Schema.Boolean,
  }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { access: { query: MyAccess, args: () => ({}) } },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const { access } = h.queries;
    const { organizationId, user } = h.props;

    if (!AsyncResult.isSuccess(access))
      return AccessHub(h, {
        user,
        children: [
          h.div
            .class('grid gap-4 sm:grid-cols-2')
            .attr('aria-busy', 'true')
            .children(
              Skeleton(h, { class: 'h-28' }),
              Skeleton(h, { class: 'h-28' })
            ),
        ],
      });

    const result = access.value;
    if (Result.isFailure(result))
      return AccessHub(h, {
        user,
        children: [
          h.div.attr('role', 'alert').children(
            EmptyState(h, {
              icon: icons.TriangleAlert,
              title: 'No pudimos consultar tus accesos',
              description: formatUnitAccessError(result.failure),
            })
          ),
        ],
      });

    const value: MyAccessValue | null = result.success;
    if (Predicate.isNull(value))
      return AccessHub(h, {
        user,
        children: [
          h.p
            .class('flex items-center gap-2 text-sm text-muted-foreground')
            .attr('role', 'status')
            .children(
              Icon(h, icons.LoaderCircle, { class: 'size-4 animate-spin' }),
              'Sincronizando tu cuenta…'
            ),
        ],
      });

    return UnitAccess(h, {
      key: 'unit-access',
      props: { access: value, organizationId, user, mobile: h.props.mobile },
    });
  },
});

export const UnitAccessScreen = UnitAccessScreenNoDeps.pipe(
  Component.provide([MyAccess.layer, EnterUnit.layer])
);
