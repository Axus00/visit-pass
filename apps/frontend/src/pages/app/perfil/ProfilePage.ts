import { AppRoute } from '#routes';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { ToggleGroup } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import {
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  Skeleton,
  cn,
  icons,
  toggleGroupClasses,
  toggleVariants,
} from '@repo/ui';

import { SessionUser } from '#domain/Session';
import { PageHeader } from '#memberships/components/PageParts';
import {
  formatUnitAccessError,
  initialsOf,
} from '#memberships/domain/UnitAccess';
import { MyAccess } from '#memberships/queries/MyAccess';
import { Avatar, BrandMark } from '#shell/components/Brand';
import { userDisplayName } from '#shell/components/UserMenu';
import { CurrentUser } from '#shell/queries/CurrentUser';
import {
  ChooseTheme,
  Theme,
  ThemePreference,
  themeOptions,
} from '#shell/theme/Theme';
import { UnitChooser } from '#shell/unitAccess/AccessHub';
import { EnterUnit, OpenApp } from '#shell/unitAccess/EnterUnit';

const ResidentialUnitId = Id('residentialUnits');

const lastSignInFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const ProfileMessage = UiSchema.TaggedEnum({
  ChangedPreference: { preference: ThemePreference },
  ToggledTheme: { value: Schema.Array(Schema.String) },
  ClickedEnterUnit: {
    residentialUnitId: ResidentialUnitId,
    alreadyActive: Schema.Boolean,
  },
  SettledEnterUnit: {},
});

/**
 * `/app/perfil`: who is signed in, their Membresías, the appearance choice
 * and "Cerrar sesión". Entrar opens `/app` in that unit, entering it first
 * when the session is elsewhere.
 */
export const ProfilePageNoDeps = Html.component({
  name: 'ProfilePage',
  props: Schema.Struct({
    /** The session's active Organization, from the WorkOS token. */
    organizationId: Schema.NullOr(Schema.String),
    user: SessionUser,
  }),
  model: Schema.Struct({
    preference: ThemePreference,
    enteringUnitId: Schema.NullOr(ResidentialUnitId),
  }),
  message: ProfileMessage,
  queries: {
    me: { query: CurrentUser, args: () => ({}) },
    access: { query: MyAccess, args: () => ({}) },
  },
}).make({
  init: () => ({ preference: 'system' as const, enteringUnitId: null }),
  update: {
    ChangedPreference: ($, { preference }) => $.evolve({ preference }),
    ToggledTheme: ($, { value }) => {
      const choice = themeOptions.find((option) => option.value === value[0]);
      if (Predicate.isUndefined(choice)) return $.model;

      return $.evolve({ preference: choice.value }).run(
        ChooseTheme.make({ preference: choice.value })
      );
    },
    ClickedEnterUnit: ($, { residentialUnitId, alreadyActive }) => {
      if (Predicate.isNotNull($.model.enteringUnitId)) return $.model;
      if (alreadyActive) return $.run(OpenApp.make({}).pipe(Command.asNoop));

      return $.evolve({ enteringUnitId: residentialUnitId }).run(
        EnterUnit.make({ residentialUnitId, thenOpenApp: true }).pipe(
          Command.map(() => ProfileMessage.SettledEnterUnit())
        )
      );
    },
    SettledEnterUnit: ($) => $.evolve({ enteringUnitId: null }),
  },
  subscriptions: () => [
    Subscription.make(
      'theme',
      Stream.map(Theme.stateChanges, ({ preference }) =>
        ProfileMessage.ChangedPreference({ preference })
      )
    ),
  ],
  view: (h, model) => {
    const { me, access } = h.queries;
    const { user, organizationId } = h.props;

    const storedUser =
      AsyncResult.isSuccess(me) && Result.isSuccess(me.value)
        ? me.value.success
        : null;
    const lastSignInAt = storedUser?.lastSignInAt ?? null;
    // The token's user first; Convex's copy fills what it lacks.
    const firstName = user.firstName ?? storedUser?.firstName ?? null;
    const lastName = user.lastName ?? storedUser?.lastName ?? null;
    const email = user.email || (storedUser?.email ?? '');
    const pictureUrl =
      user.profilePictureUrl ?? storedUser?.profilePictureUrl ?? null;
    const hasName =
      Predicate.isNotNull(firstName) || Predicate.isNotNull(lastName);
    const displayName = hasName
      ? userDisplayName(firstName, lastName)
      : email || 'Tu cuenta';

    const memberships = (() => {
      if (!AsyncResult.isSuccess(access)) return Skeleton(h, { class: 'h-16' });

      const result = access.value;
      if (Result.isFailure(result))
        return h.p
          .attr('role', 'alert')
          .class('text-destructive')
          .children(formatUnitAccessError(result.failure));
      if (Predicate.isNull(result.success))
        return Skeleton(h, { class: 'h-16' });
      if (result.success.units.length === 0)
        return h.p
          .class('text-muted-foreground')
          .children('Aún no tienes Membresías activas.');

      return UnitChooser(h, {
        units: result.success.units,
        enteringUnitId: model.enteringUnitId,
        onEnterUnit: (unit) =>
          ProfileMessage.ClickedEnterUnit({
            residentialUnitId: unit._id,
            alreadyActive: unit.externalOrganizationId === organizationId,
          }),
      });
    })();

    return h.div.class('min-h-dvh bg-background text-foreground').children(
      h.header
        .class('bg-navy text-navy-foreground')
        .children(
          h.div
            .class(
              'mx-auto flex max-w-3xl items-center justify-between gap-6 px-4 py-4 sm:px-6'
            )
            .children(BrandMark(h))
        ),
      h.main
        .class(
          'mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-10'
        )
        .children(
          ButtonLink(h, {
            href: AppRoute.AppHome.href(),
            variant: 'ghost',
            class: '-ml-2 w-fit',
          }).children(Icon(h, icons.ArrowLeft), 'Volver a la app'),
          PageHeader(h, { title: 'Mi perfil' }),
          Card(h).children(
            CardContent(h, {
              class:
                'flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left',
            }).children(
              Avatar(h, {
                pictureUrl,
                initials: initialsOf(displayName),
                alt: displayName,
                class: 'size-20',
                fallbackClass: 'text-xl',
              }),
              h.div
                .class('flex min-w-0 flex-1 flex-col gap-1')
                .children(
                  h.p.class('text-xl font-semibold').children(displayName),
                  h.p.class('break-all text-muted-foreground').children(email),
                  Predicate.isNotNull(lastSignInAt)
                    ? h.p
                        .class('text-xs text-muted-foreground')
                        .children(
                          'Último inicio de sesión: ',
                          lastSignInFormat.format(lastSignInAt)
                        )
                    : null
                )
            ),
            CardContent(h).children(
              h.p
                .class(
                  'flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground'
                )
                .children(
                  Icon(h, icons.KeyRound, { class: 'mt-0.5 size-4 shrink-0' }),
                  'Tu nombre, correo, foto y contraseña los administra el proveedor de inicio de sesión. Puedes cambiarlos allí.'
                )
            )
          ),
          Card(h).children(
            CardHeader(h).children(
              CardTitle(h, { class: 'text-lg' }).children('Mis Membresías'),
              CardDescription(h).children(
                'Las Unidades residenciales donde tienes un Rol.'
              )
            ),
            CardContent(h).children(memberships)
          ),
          Card(h).children(
            CardHeader(h).children(
              CardTitle(h, { class: 'text-lg' }).children('Apariencia'),
              CardDescription(h).children('Se guarda en este dispositivo.')
            ),
            CardContent(h).children(
              ToggleGroup(h, {
                props: {
                  value: [model.preference],
                  items: themeOptions.map(({ value }) => ({ value })),
                },
                onEmit: ({ value }) => ProfileMessage.ToggledTheme({ value }),
                view: (toggleGroup) =>
                  toggleGroup
                    .root(
                      h.div
                        .attrs({
                          'data-slot': 'toggle-group',
                          'data-variant': 'outline',
                          'data-spacing': '2',
                          'aria-label': 'Apariencia',
                        })
                        .style({ '--gap': '2' })
                        .class(
                          cn(
                            toggleGroupClasses.root,
                            'grid w-full grid-cols-1 sm:grid-cols-3'
                          )
                        )
                    )
                    .children(
                      themeOptions.map(({ value, label, icon }) =>
                        toggleGroup
                          .item({
                            element: h.button
                              .attrs({
                                type: 'button',
                                'data-slot': 'toggle-group-item',
                                'data-variant': 'outline',
                                'data-size': 'default',
                                'data-spacing': '2',
                              })
                              .class(
                                cn(
                                  toggleGroupClasses.item,
                                  toggleVariants({
                                    variant: 'outline',
                                    size: 'default',
                                  }),
                                  'h-12 justify-start gap-3 px-4 data-pressed:border-primary data-pressed:bg-primary/10 data-pressed:text-primary'
                                )
                              ),
                            value,
                          })
                          .children(Icon(h, icon), label)
                      )
                    ),
              })
            )
          ),
          ButtonLink(h, {
            href: AppRoute.SignOut.href(),
            variant: 'destructive',
            size: 'lg',
            class: 'w-full sm:w-fit',
          }).children(Icon(h, icons.LogOut), 'Cerrar sesión')
        )
    );
  },
});

export const ProfilePage = ProfilePageNoDeps.pipe(
  Component.provide([
    CurrentUser.layer,
    MyAccess.layer,
    EnterUnit.layer,
    OpenApp.layer,
    ChooseTheme.layer,
  ])
);
