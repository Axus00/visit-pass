import { AppRoute } from '#routes';
import { Schema, Stream } from 'effect';
import { Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Icon, icons, menuClasses, tw } from '@repo/ui';

import { DropdownMenu } from '#common/components/DropdownMenu';
import { SessionUser } from '#domain/Session';
import {
  ChooseTheme,
  Theme,
  ThemePreference,
  isThemePreference,
  themeOptions,
} from '#shell/theme/Theme';

import { Avatar } from './Brand.ts';

/** "Ana Pérez", one of the two, or "Usuario"; empty names count as missing. */
export const userDisplayName = (
  firstName: string | null,
  lastName: string | null
): string => [firstName, lastName].filter(Boolean).join(' ') || 'Usuario';

/** Account avatar with picture or name/email initials. */
export const UserAvatar = <M>(h: Html.H<M>, user: SessionUser) => {
  const parts = [user.firstName, user.lastName].filter((p): p is string =>
    Boolean(p)
  );
  const fullName = parts.join(' ');
  const initials =
    parts
      .map((p) => p[0])
      .join('')
      .toUpperCase() ||
    user.email[0]?.toUpperCase() ||
    '?';
  const label = fullName ? `Foto de perfil de ${fullName}` : 'Foto de perfil';

  return Avatar(h, {
    pictureUrl: user.profilePictureUrl,
    initials,
    alt: label,
    label,
    title: fullName || user.email,
  });
};

const UserMenuMessage = UiSchema.TaggedEnum({
  ChangedPreference: { preference: ThemePreference },
  PickedItem: { value: Schema.String },
});

const triggerClass = tw`rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`;
const groupAttrs = {
  role: 'group',
  'data-slot': 'dropdown-menu-group',
} as const;
const itemAttrs = {
  'data-slot': 'dropdown-menu-item',
  'data-variant': 'default',
} as const;

/** Header avatar button and account menu: identity, profile, appearance and sign-out. */
export const UserAvatarMenuNoDeps = Html.component({
  name: 'UserAvatarMenu',
  props: Schema.Struct({ user: SessionUser }),
  model: Schema.Struct({ preference: ThemePreference }),
  message: UserMenuMessage,
}).make({
  init: () => ({ preference: 'system' as const }),
  update: {
    ChangedPreference: ($, { preference }) => $.evolve({ preference }),
    PickedItem: ($, { value }) =>
      isThemePreference(value)
        ? $.evolve({ preference: value }).run(
            ChooseTheme.make({ preference: value })
          )
        : $.model,
  },
  subscriptions: () => [
    Subscription.make(
      'theme',
      Stream.map(Theme.stateChanges, ({ preference }) =>
        UserMenuMessage.ChangedPreference({ preference })
      )
    ),
  ],
  view: (h, model) => {
    const { user } = h.props;
    const hasName = Boolean(user.firstName || user.lastName);
    const displayName = hasName
      ? userDisplayName(user.firstName, user.lastName)
      : 'Sesión iniciada';
    const profile = { value: 'profile', label: 'Mi perfil' };
    const signout = { value: 'signout', label: 'Cerrar sesión' };
    const items = [
      profile,
      ...themeOptions.map(({ value, label }) => ({
        value,
        label,
        checked: value === model.preference,
      })),
      signout,
    ];
    const identity = h.div
      .class('px-2 py-2')
      .children(
        h.div
          .class('min-w-0 flex-1')
          .children(
            h.p.class('truncate text-sm font-medium').children(displayName),
            h.p
              .class('truncate text-sm text-muted-foreground')
              .children(user.email)
          )
      );

    return DropdownMenu(h, {
      props: { items, align: 'end', sideOffset: 4, popupClass: tw`w-64` },
      onEmit: { Picked: ({ value }) => UserMenuMessage.PickedItem({ value }) },
      view: (menu) => {
        const trigger = menu
          .trigger({
            element: h.button
              .attrs({
                'data-slot': 'dropdown-menu-trigger',
                'aria-label': 'Abrir menú de usuario',
              })
              .class(triggerClass),
          })
          .children(UserAvatar(h, user));
        const popup =
          menu.shown &&
          menu.positioner(h.div).children(
            menu.popup(h.div).children(
              identity,
              menu.separator(h.div),
              h.div.attrs(groupAttrs).children(
                menu
                  .linkItem({
                    element: h.a
                      .attrs({ ...itemAttrs, href: AppRoute.Profile.href() })
                      .class(menuClasses.item),
                    value: profile.value,
                  })
                  .children(Icon(h, icons.UserRound), profile.label)
              ),
              menu.separator(h.div),
              menu
                .group({
                  element: h.div.attr('data-slot', 'dropdown-menu-group'),
                  group: 'appearance',
                })
                .children(
                  menu
                    .groupLabel({
                      element: h.div
                        .attr('data-slot', 'dropdown-menu-label')
                        .class(menuClasses.groupLabel),
                      group: 'appearance',
                    })
                    .children('Apariencia'),
                  menu.radioGroup(h.div).children(
                    themeOptions.map(({ value, label, icon }) =>
                      menu
                        .radioItem({
                          element: h.div
                            .attr('data-slot', 'dropdown-menu-radio-item')
                            .class(menuClasses.checkableItem),
                          value,
                        })
                        .children(
                          h.span
                            .attr(
                              'data-slot',
                              'dropdown-menu-radio-item-indicator'
                            )
                            .class(menuClasses.itemIndicator)
                            .children(
                              menu
                                .radioItemIndicator({ element: h.span, value })
                                ?.children(Icon(h, icons.Check))
                            ),
                          Icon(h, icon),
                          label
                        )
                    )
                  )
                ),
              menu.separator(h.div),
              h.div.attrs(groupAttrs).children(
                menu
                  .linkItem({
                    element: h.a
                      .attrs({ ...itemAttrs, href: AppRoute.SignOut.href() })
                      .class(menuClasses.item),
                    value: signout.value,
                  })
                  .children(Icon(h, icons.LogOut), signout.label)
              )
            )
          );
        return h.div.style({ display: 'contents' }).children(trigger, popup);
      },
    });
  },
});

export const UserAvatarMenu = UserAvatarMenuNoDeps.pipe(
  Component.provide(ChooseTheme.layer)
);
