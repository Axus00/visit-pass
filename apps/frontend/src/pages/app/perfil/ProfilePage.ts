import { AppNavigation, AppRoute } from '#routes';
import { Predicate, Result, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Router, Subscription, UiSchema } from 'effect/ui';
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
  tw,
} from '@repo/ui';

import { PageHeader } from '#common/components/PageParts';
import { SessionUser } from '#domain/Session';
import { formatUnitAccessError, initialsOf } from '#domain/UnitAccess';
import { MyAccess } from '#memberships/queries/MyAccess';
import { Avatar } from '#shell/components/Brand';
import { userDisplayName } from '#shell/components/UserMenu';
import { CurrentUser } from '#shell/queries/CurrentUser';
import {
  ChooseTheme,
  Theme,
  ThemePreference,
  isThemePreference,
  themeOptions,
} from '#shell/theme/Theme';
import { ShellFrame, UnitChooser } from '#shell/unitAccess/AccessHub';
import { EnterUnit } from '#shell/unitAccess/EnterUnit';

const ResidentialUnitId = Id('residentialUnits');

const lastSignInFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const cls = {
  main: tw`mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-10`,
  profileRow: tw`flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left`,
  providerNote: tw`flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground`,
  toggleRoot: cn(
    toggleGroupClasses.root,
    'grid w-full grid-cols-1 sm:grid-cols-3'
  ),
  toggleItem: cn(
    toggleGroupClasses.item,
    toggleVariants({ variant: 'outline', size: 'default' }),
    'h-12 justify-start gap-3 px-4 data-pressed:border-primary data-pressed:bg-primary/10 data-pressed:text-primary'
  ),
};

const toggleRootAttrs = {
  'data-slot': 'toggle-group',
  'data-variant': 'outline',
  'data-spacing': '2',
  'aria-label': 'Apariencia',
} as const;

const toggleItemAttrs = {
  type: 'button',
  'data-slot': 'toggle-group-item',
  'data-variant': 'outline',
  'data-size': 'default',
  'data-spacing': '2',
} as const;

export const ProfileMessage = UiSchema.TaggedEnum({
  ChangedPreference: { preference: ThemePreference },
  ToggledTheme: { value: Schema.Array(Schema.String) },
  ClickedEnterUnit: {
    residentialUnitId: ResidentialUnitId,
    alreadyActive: Schema.Boolean,
  },
  SettledEnterUnit: {},
});

/** `/app/perfil`: account summary, active Membresías, appearance selector and sign-out. */
export const ProfilePageNoDeps = Html.component({
  name: 'ProfilePage',
  props: Schema.Struct({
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
    ToggledTheme: ($, { value }) =>
      isThemePreference(value[0])
        ? $.evolve({ preference: value[0] }).run(
            ChooseTheme.make({ preference: value[0] })
          )
        : $.model,
    ClickedEnterUnit: ($, { residentialUnitId, alreadyActive }) => {
      if (Predicate.isNotNull($.model.enteringUnitId)) return $.model;
      if (alreadyActive)
        return $.run(AppNavigation.AppHome.push().pipe(Command.asNoop));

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

    const storedUser = AsyncResult.isSuccess(me)
      ? Result.getOrNull(me.value)
      : null;
    const lastSignInAt = storedUser?.lastSignInAt ?? null;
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

    const memberships = !AsyncResult.isSuccess(access)
      ? Skeleton(h, { class: tw`h-16` })
      : Result.match(access.value, {
          onFailure: (error) =>
            h.p
              .attr('role', 'alert')
              .class('text-destructive')
              .children(formatUnitAccessError(error)),
          onSuccess: (value) =>
            Predicate.isNull(value)
              ? Skeleton(h, { class: tw`h-16` })
              : value.units.length === 0
                ? h.p
                    .class('text-muted-foreground')
                    .children('Aún no tienes Membresías activas.')
                : UnitChooser(h, {
                    units: value.units,
                    enteringUnitId: model.enteringUnitId,
                    onEnterUnit: (unit) =>
                      ProfileMessage.ClickedEnterUnit({
                        residentialUnitId: unit._id,
                        alreadyActive:
                          unit.externalOrganizationId === organizationId,
                      }),
                  }),
        });

    const themeToggle = ToggleGroup(h, {
      props: {
        value: [model.preference],
        items: themeOptions.map(({ value }) => ({ value })),
      },
      onEmit: ({ value }) => ProfileMessage.ToggledTheme({ value }),
      view: (tg) =>
        tg
          .root(
            h.div
              .attrs(toggleRootAttrs)
              .style({ '--gap': '2' })
              .class(cls.toggleRoot)
          )
          .children(
            themeOptions.map(({ value, label, icon }) =>
              tg
                .item({
                  element: h.button
                    .attrs(toggleItemAttrs)
                    .class(cls.toggleItem),
                  value,
                })
                .children(Icon(h, icon), label)
            )
          ),
    });

    return ShellFrame(h, {
      maxWidth: tw`max-w-3xl`,
      mainClass: cls.main,
    }).children(
      ButtonLink(h, {
        href: AppRoute.AppHome.href(),
        variant: 'ghost',
        class: tw`-ml-2 w-fit`,
      }).children(Icon(h, icons.ArrowLeft), 'Volver a la app'),
      PageHeader(h, { title: 'Mi perfil' }),
      Card(h).children(
        CardContent(h, { class: cls.profileRow }).children(
          Avatar(h, {
            pictureUrl,
            initials: initialsOf(displayName),
            alt: displayName,
            class: tw`size-20`,
            fallbackClass: tw`text-xl`,
          }),
          h.div
            .class('flex min-w-0 flex-1 flex-col gap-1')
            .children(
              h.p.class('text-xl font-semibold').children(displayName),
              h.p.class('break-all text-muted-foreground').children(email),
              Predicate.isNotNull(lastSignInAt) &&
                h.p
                  .class('text-xs text-muted-foreground')
                  .children(
                    'Último inicio de sesión: ',
                    lastSignInFormat.format(lastSignInAt)
                  )
            )
        ),
        CardContent(h).children(
          h.p
            .class(cls.providerNote)
            .children(
              Icon(h, icons.KeyRound, { class: tw`mt-0.5 size-4 shrink-0` }),
              'Tu nombre, correo, foto y contraseña los administra el proveedor de inicio de sesión. Puedes cambiarlos allí.'
            )
        )
      ),
      Card(h).children(
        CardHeader(h).children(
          CardTitle(h, { class: tw`text-lg` }).children('Mis Membresías'),
          CardDescription(h).children(
            'Las Unidades residenciales donde tienes un Rol.'
          )
        ),
        CardContent(h).children(memberships)
      ),
      Card(h).children(
        CardHeader(h).children(
          CardTitle(h, { class: tw`text-lg` }).children('Apariencia'),
          CardDescription(h).children('Se guarda en este dispositivo.')
        ),
        CardContent(h).children(themeToggle)
      ),
      ButtonLink(h, {
        href: AppRoute.SignOut.href(),
        variant: 'destructive',
        size: 'lg',
        class: tw`w-full sm:w-fit`,
      }).children(Icon(h, icons.LogOut), 'Cerrar sesión')
    );
  },
});

export const ProfilePage = ProfilePageNoDeps.pipe(
  Component.provide([
    CurrentUser.layer,
    MyAccess.layer,
    EnterUnit.layer,
    Router.Push.layer,
    ChooseTheme.layer,
  ])
);
