import { AppRoute } from '#routes';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { Component, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';

import { Icon, cn, icons, menuClasses } from '@repo/ui';

import { SessionUser } from '#domain/Session';
import {
  ChooseTheme,
  Theme,
  ThemePreference,
  themeOptions,
} from '#shell/theme/Theme';

import { Avatar } from './Brand.ts';

/** "Ana Pérez", one of the two, or "Usuario"; empty names count as missing. */
export const userDisplayName = (
  firstName: string | null,
  lastName: string | null
): string => {
  const hasFullName = Boolean(firstName) && Boolean(lastName);
  if (hasFullName) return `${firstName} ${lastName}`;

  return firstName || lastName || 'Usuario';
};

/**
 * The account avatar: the picture, or the initials of the name or the email,
 * named "Foto de perfil de <nombre>" for assistive technology.
 */
export const UserAvatar = <M>(h: Html.H<M>, user: SessionUser) => {
  const nameParts = [user.firstName, user.lastName].filter(
    (part): part is string => Boolean(part)
  );
  const initialsFromName = nameParts.map((part) => part[0]).join('');
  const initials =
    initialsFromName.toUpperCase() || user.email[0]?.toUpperCase() || '?';
  const fullName = nameParts.join(' ');
  const label = fullName ? `Foto de perfil de ${fullName}` : 'Foto de perfil';

  return Avatar(h, {
    pictureUrl: user.profilePictureUrl,
    initials,
    alt: label,
    label,
    title: fullName || user.email,
  });
};

/** The popover a kit positioner is, reset so only the popup draws. */
export const menuPositionerClass = cn(
  menuClasses.positioner,
  'm-0 overflow-visible border-0 bg-transparent p-0'
);

const UserMenuMessage = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  ChangedPreference: { preference: ThemePreference },
  PickedItem: { value: Schema.String },
});

const profileItem = 'profile';
const signOutItem = 'signout';
const appearanceGroup = 'appearance';

/**
 * The avatar button of the app's headers and its account menu: who is
 * signed in, "Mi perfil", the appearance choice and "Cerrar sesión".
 */
export const UserAvatarMenuNoDeps = Html.component({
  name: 'UserAvatarMenu',
  props: Schema.Struct({ user: SessionUser }),
  model: Schema.Struct({
    open: Schema.Boolean,
    preference: ThemePreference,
  }),
  message: UserMenuMessage,
}).make({
  init: () => ({ open: false, preference: 'system' as const }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false }),
    ChangedPreference: ($, { preference }) => $.evolve({ preference }),
    PickedItem: ($, { value }) => {
      const choice = themeOptions.find((option) => option.value === value);
      if (Predicate.isUndefined(choice)) return $.model;

      return $.evolve({ preference: choice.value }).run(
        ChooseTheme.make({ preference: choice.value })
      );
    },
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
    const items = [
      { value: profileItem, label: 'Mi perfil' },
      ...themeOptions.map(({ value, label }) => ({
        value,
        label,
        checked: value === model.preference,
      })),
      { value: signOutItem, label: 'Cerrar sesión' },
    ];

    return Menu(h, {
      props: {
        open: model.open,
        items,
        align: 'end',
        sideOffset: 4,
      },
      onEmit: {
        RequestedOpen: () => UserMenuMessage.RequestedOpen(),
        RequestedClose: () => UserMenuMessage.RequestedClose(),
        Picked: ({ value }) => UserMenuMessage.PickedItem({ value }),
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: (menu) =>
        h.div.style({ display: 'contents' }).children(
          menu
            .trigger({
              element: h.button
                .attr('data-slot', 'dropdown-menu-trigger')
                .attr('aria-label', 'Abrir menú de usuario')
                .class(
                  'rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
                ),
            })
            .children(UserAvatar(h, user)),
          menu.open || menu.mounted
            ? menu.positioner(h.div.class(menuPositionerClass)).children(
                menu
                  .popup(
                    h.div
                      .attr('data-slot', 'dropdown-menu-content')
                      .class(cn(menuClasses.popup, 'w-64'))
                  )
                  .children(
                    h.div
                      .class('px-2 py-2')
                      .children(
                        h.div
                          .class('min-w-0 flex-1')
                          .children(
                            h.p
                              .class('truncate text-sm font-medium')
                              .children(
                                hasName
                                  ? userDisplayName(
                                      user.firstName,
                                      user.lastName
                                    )
                                  : 'Sesión iniciada'
                              ),
                            h.p
                              .class('truncate text-sm text-muted-foreground')
                              .children(user.email)
                          )
                      ),
                    menu.separator(
                      h.div
                        .attr('data-slot', 'dropdown-menu-separator')
                        .class(menuClasses.separator)
                    ),
                    h.div
                      .attrs({
                        role: 'group',
                        'data-slot': 'dropdown-menu-group',
                      })
                      .children(
                        menu
                          .linkItem({
                            element: h.a
                              .attrs({
                                'data-slot': 'dropdown-menu-item',
                                'data-variant': 'default',
                                href: AppRoute.Profile.href(),
                              })
                              .class(menuClasses.item),
                            value: profileItem,
                          })
                          .children(Icon(h, icons.UserRound), 'Mi perfil')
                      ),
                    menu.separator(
                      h.div
                        .attr('data-slot', 'dropdown-menu-separator')
                        .class(menuClasses.separator)
                    ),
                    menu
                      .group({
                        element: h.div.attr('data-slot', 'dropdown-menu-group'),
                        group: appearanceGroup,
                      })
                      .children(
                        menu
                          .groupLabel({
                            element: h.div
                              .attr('data-slot', 'dropdown-menu-label')
                              .class(menuClasses.groupLabel),
                            group: appearanceGroup,
                          })
                          .children('Apariencia'),
                        menu
                          .radioGroup(
                            h.div.attr('data-slot', 'dropdown-menu-radio-group')
                          )
                          .children(
                            themeOptions.map(({ value, label, icon }) =>
                              menu
                                .radioItem({
                                  element: h.div
                                    .attr(
                                      'data-slot',
                                      'dropdown-menu-radio-item'
                                    )
                                    .class(menuClasses.checkableItem),
                                  value,
                                })
                                .children(
                                  h.span
                                    .attrs({
                                      'data-slot':
                                        'dropdown-menu-radio-item-indicator',
                                    })
                                    .class(menuClasses.itemIndicator)
                                    .children(
                                      menu
                                        .radioItemIndicator({
                                          element: h.span,
                                          value,
                                        })
                                        ?.children(Icon(h, icons.Check)) ?? null
                                    ),
                                  Icon(h, icon),
                                  label
                                )
                            )
                          )
                      ),
                    menu.separator(
                      h.div
                        .attr('data-slot', 'dropdown-menu-separator')
                        .class(menuClasses.separator)
                    ),
                    h.div
                      .attrs({
                        role: 'group',
                        'data-slot': 'dropdown-menu-group',
                      })
                      .children(
                        menu
                          .linkItem({
                            element: h.a
                              .attrs({
                                'data-slot': 'dropdown-menu-item',
                                'data-variant': 'default',
                                href: AppRoute.SignOut.href(),
                              })
                              .class(
                                cn(menuClasses.item, 'flex items-center gap-2')
                              ),
                            value: signOutItem,
                          })
                          .children(Icon(h, icons.LogOut), 'Cerrar sesión')
                      )
                  )
              )
            : null
        ),
    });
  },
});

export const UserAvatarMenu = UserAvatarMenuNoDeps.pipe(
  Component.provide(ChooseTheme.layer)
);
