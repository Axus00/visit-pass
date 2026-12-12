import { AppNavigation } from '#routes';
import { Predicate, Result, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Router, UiSchema, type View } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import { Icon, Skeleton, icons, tw } from '@repo/ui';

import { EmptyState } from '#common/components/PageParts';
import { SessionUser } from '#domain/Session';
import { formatUnitAccessError } from '#domain/UnitAccess';
import { MyAccess } from '#memberships/queries/MyAccess';
import {
  UnitWorkspace,
  WorkspaceSection,
} from '#shell/workspace/UnitWorkspace';
import { PendingInvitationsFeature } from '#shell/workspace/WorkspaceFeatures';

import { AccessHub, UnitChooser } from './AccessHub.ts';
import { EnterUnit } from './EnterUnit.ts';

const ResidentialUnitId = Id('residentialUnits');

export const UnitAccessMessage = UiSchema.TaggedEnum({
  ChangedAccess: {},
  ClickedEnterUnit: { residentialUnitId: ResidentialUnitId },
  SettledEnterUnit: {},
});
type UnitAccessMessage = typeof UnitAccessMessage.Type;

/**
 * `/app` and its section URLs: loads `MyAccess`, answers pending Invitaciones, auto-enters a lone
 * unit once, or renders the chooser / active `UnitWorkspace`.
 */
export const UnitAccessScreenNoDeps = Html.component({
  name: 'UnitAccessScreen',
  props: Schema.Struct({
    organizationId: Schema.NullOr(Schema.String),
    user: SessionUser,
    mobile: Schema.Boolean,
    section: WorkspaceSection,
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
      onChange: () => UnitAccessMessage.ChangedAccess(),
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

      // No unit, so no workspace can show a section past Inicio.
      const isSectionUnavailable =
        access.units.length === 0 && $.props.section !== 'home';
      if (isSectionUnavailable)
        return $.run(AppNavigation.AppHome.replace().pipe(Command.asNoop));

      const [onlyUnit] = access.units;
      const unitId = onlyUnit?.residentialUnit._id;
      const mustAutoEnter =
        access.units.length === 1 &&
        onlyUnit?.residentialUnit.externalOrganizationId !==
          $.props.organizationId &&
        Predicate.isNotUndefined(unitId) &&
        !$.model.hasAutoEntered &&
        Predicate.isNull($.model.enteringUnitId);
      if (!mustAutoEnter) return $.model;

      return $.evolve({ enteringUnitId: unitId, hasAutoEntered: true }).run(
        Command.as(
          EnterUnit.make({ residentialUnitId: unitId, thenOpenApp: false }),
          UnitAccessMessage.SettledEnterUnit()
        )
      );
    },
    ClickedEnterUnit: ($, { residentialUnitId }) =>
      Predicate.isNotNull($.model.enteringUnitId)
        ? $.model
        : $.evolve({ enteringUnitId: residentialUnitId }).run(
            Command.as(
              EnterUnit.make({ residentialUnitId, thenOpenApp: false }),
              UnitAccessMessage.SettledEnterUnit()
            )
          ),
    SettledEnterUnit: ($) => $.evolve({ enteringUnitId: null }),
  },
  view: (h, model) => {
    const { access } = h.queries;
    const { organizationId, user, mobile, section } = h.props;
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
            Skeleton(h, { class: tw`h-28` }),
            Skeleton(h, { class: tw`h-28` })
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
            Icon(h, icons.LoaderCircle, { class: tw`size-4 animate-spin` }),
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
          section,
        },
      });

    const hasInvitations = value.pendingInvitations.length > 0;
    const invitations =
      hasInvitations &&
      PendingInvitationsFeature.render(h, {
        fallback: () => h.text(''),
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
  Component.provide([MyAccess.layer, EnterUnit.layer, Router.Replace.layer])
);
