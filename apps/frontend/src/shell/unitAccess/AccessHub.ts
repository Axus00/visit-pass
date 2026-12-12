import * as Predicate from 'effect/Predicate';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Button, Card, Icon, type Icon as IconShape, icons } from '@repo/ui';

import type { SessionUser } from '#domain/Session';
import { PageHeader } from '#memberships/components/PageParts';
import {
  type AccessibleUnit,
  type ResidentialUnitId,
  type Role,
  formatApartmentLabel,
  formatRole,
  formatRoleWithApartment,
} from '#memberships/domain/UnitAccess';

import { BrandMark } from '../components/Brand.ts';
import { UserAvatarMenu } from '../components/UserMenu.ts';

/**
 * The frame of every `/app` screen that is not the Administrador workspace:
 * the navy header with the account menu, then a "Bienvenido" title block and
 * the screen's content.
 */
export const AccessHub = <
  M,
  C extends View.Children<M>,
  D extends View.Children<M> = [],
  A extends View.Children<M> = [],
>(
  h: Html.H<M>,
  options: {
    readonly user: SessionUser | null;
    readonly title?: string | undefined;
    readonly description?: D | undefined;
    readonly actions?: A | undefined;
    readonly children: C;
  }
) =>
  h.div.class('min-h-dvh bg-background text-foreground').children(
    h.header.class('bg-navy text-navy-foreground').children(
      h.div
        .class(
          'mx-auto flex max-w-5xl items-center justify-between gap-6 px-4 py-4 sm:px-6'
        )
        .children(
          BrandMark(h),
          Predicate.isNull(options.user)
            ? null
            : UserAvatarMenu(h, {
                key: 'user-menu',
                props: { user: options.user },
              })
        )
    ),
    h.main
      .class('mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12')
      .children(
        PageHeader(h, {
          eyebrow: 'Bienvenido',
          title: options.title ?? 'Tu acceso',
          description: options.description,
          actions: options.actions,
        }),
        ...options.children
      )
  );

const roleIcons: Record<Role, IconShape> = {
  resident: icons.Home,
  gatekeeper: icons.DoorOpen,
  administrator: icons.ShieldCheck,
};

/**
 * One card per Unidad residencial the person belongs to, each with its Rol,
 * or "Varios accesos" and every Rol, and an Entrar button. While one unit is
 * being entered, every Entrar is disabled and that one spins.
 */
export const UnitChooser = <M>(
  h: Html.H<M>,
  options: {
    readonly units: ReadonlyArray<AccessibleUnit>;
    readonly enteringUnitId: ResidentialUnitId | null;
    readonly onEnterUnit: (unit: AccessibleUnit['residentialUnit']) => M;
  }
) => {
  const isEntering = Predicate.isNotNull(options.enteringUnitId);

  return h.ul.class('grid gap-4 sm:grid-cols-2').children(
    options.units.map(({ residentialUnit, memberships }) => {
      const singleMembership =
        memberships.length === 1 ? memberships[0] : undefined;
      const icon = Predicate.isUndefined(singleMembership)
        ? icons.Building2
        : roleIcons[singleMembership.role];
      const isTarget = options.enteringUnitId === residentialUnit._id;
      const apartment = singleMembership?.apartment;

      return h.li
        .key(residentialUnit._id)
        .class('min-w-0')
        .children(
          Card(h, {
            class:
              'group relative h-full flex-row items-center gap-4 px-5 py-5 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:bg-accent/60',
          }).children(
            h.span
              .class(
                'grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary'
              )
              .children(Icon(h, icon, { class: 'size-6' })),
            h.div
              .id(residentialUnit._id)
              .class('flex min-w-0 flex-1 flex-col gap-0.5')
              .children(
                h.p
                  .class(
                    'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                  )
                  .children(
                    Predicate.isUndefined(singleMembership)
                      ? 'Varios accesos'
                      : formatRole(singleMembership.role)
                  ),
                h.p
                  .class('font-semibold wrap-anywhere')
                  .children(residentialUnit.name),
                Predicate.isNotNullish(apartment)
                  ? h.p
                      .class('text-sm wrap-anywhere text-muted-foreground')
                      .children(
                        formatApartmentLabel(
                          apartment,
                          residentialUnit.groupingWord
                        )
                      )
                  : null,
                ...(Predicate.isUndefined(singleMembership)
                  ? memberships.map((membership) =>
                      h.p
                        .key(membership._id)
                        .class('text-sm wrap-anywhere text-muted-foreground')
                        .children(
                          formatRoleWithApartment(
                            membership,
                            residentialUnit.groupingWord
                          )
                        )
                    )
                  : [])
              ),
            Button(h, {
              size: 'icon',
              variant: 'ghost',
              class: 'after:absolute after:inset-0',
              disabled: isEntering,
            })
              .attrs({
                'aria-label': isTarget ? 'Entrando…' : 'Entrar',
                'aria-describedby': residentialUnit._id,
              })
              .on('click', options.onEnterUnit(residentialUnit))
              .children(
                isTarget
                  ? Icon(h, icons.LoaderCircle, {
                      class: 'size-5 animate-spin',
                    })
                  : Icon(h, icons.ChevronRight, {
                      class:
                        'size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5',
                    })
              )
          )
        );
    })
  );
};
