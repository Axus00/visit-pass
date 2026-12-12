import { Predicate } from 'effect';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import {
  Button,
  Card,
  Icon,
  type Icon as IconShape,
  cn,
  icons,
  tw,
} from '@repo/ui';

import { PageHeader } from '#common/components/PageParts';
import type { SessionUser } from '#domain/Session';
import {
  type AccessibleUnit,
  type ResidentialUnitId,
  type Role,
  formatApartmentLabel,
  formatRole,
  formatRoleWithApartment,
} from '#domain/UnitAccess';
import { BrandMark } from '#shell/components/Brand';
import { UserAvatarMenu } from '#shell/components/UserMenu';

const headerBarClass = tw`mx-auto flex items-center justify-between gap-6 px-4 py-4 sm:px-6`;
const unitCardClass = tw`group relative h-full flex-row items-center gap-4 px-5 py-5 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:bg-accent/60`;
const unitIconClass = tw`grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary`;
const eyebrowClass = tw`text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase`;
const chevronClass = tw`size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5`;

/** Navy top bar and page shell; caller chains children onto `<main>`. */
export const ShellFrame = <M>(
  h: Html.H<M>,
  options: {
    readonly user?: SessionUser | null | undefined;
    readonly maxWidth?: string | undefined;
    readonly mainClass: string;
  }
) =>
  h.main.class(options.mainClass).forward((main) =>
    h.div.class('min-h-dvh bg-background text-foreground').children(
      h.header.class('bg-navy text-navy-foreground').children(
        h.div
          .class(cn(headerBarClass, options.maxWidth ?? 'max-w-5xl'))
          .children(
            BrandMark(h),
            Predicate.isNotNullish(options.user) &&
              UserAvatarMenu(h, {
                key: 'user-menu',
                props: { user: options.user },
              })
          )
      ),
      main
    )
  );

/** Frame for `/app` screens outside the Administrador workspace. */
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
  ShellFrame(h, {
    user: options.user,
    mainClass:
      'mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12',
  }).children(
    PageHeader(h, {
      eyebrow: 'Bienvenido',
      title: options.title ?? 'Tu acceso',
      description: options.description,
      actions: options.actions,
    }),
    options.children
  );

const roleIcons: Record<Role, IconShape> = {
  resident: icons.Home,
  gatekeeper: icons.DoorOpen,
  administrator: icons.ShieldCheck,
};

/** One card per accessible Unidad residencial with its Roles and an Entrar button. */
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
      const single = memberships.length === 1 ? memberships[0] : undefined;
      const isTarget = options.enteringUnitId === residentialUnit._id;
      const apartment = single?.apartment;
      const icon = Predicate.isUndefined(single)
        ? icons.Building2
        : roleIcons[single.role];

      return h.li
        .key(residentialUnit._id)
        .class('min-w-0')
        .children(
          Card(h, { class: unitCardClass }).children(
            h.span
              .class(unitIconClass)
              .children(Icon(h, icon, { class: tw`size-6` })),
            h.div
              .id(residentialUnit._id)
              .class('flex min-w-0 flex-1 flex-col gap-0.5')
              .children(
                h.p
                  .class(eyebrowClass)
                  .children(
                    Predicate.isUndefined(single)
                      ? 'Varios accesos'
                      : formatRole(single.role)
                  ),
                h.p
                  .class('font-semibold wrap-anywhere')
                  .children(residentialUnit.name),
                Predicate.isNotNullish(apartment) &&
                  h.p
                    .class('text-sm wrap-anywhere text-muted-foreground')
                    .children(
                      formatApartmentLabel(
                        apartment,
                        residentialUnit.groupingWord
                      )
                    ),
                Predicate.isUndefined(single) &&
                  memberships.map((m) =>
                    h.p
                      .key(m._id)
                      .class('text-sm wrap-anywhere text-muted-foreground')
                      .children(
                        formatRoleWithApartment(m, residentialUnit.groupingWord)
                      )
                  )
              ),
            Button(h, {
              size: 'icon',
              variant: 'ghost',
              class: tw`after:absolute after:inset-0`,
              disabled: isEntering,
            })
              .attrs({
                'aria-label': isTarget ? 'Entrando…' : 'Entrar',
                'aria-describedby': residentialUnit._id,
              })
              .on('click', options.onEnterUnit(residentialUnit))
              .children(
                Icon(h, isTarget ? icons.LoaderCircle : icons.ChevronRight, {
                  class: isTarget ? tw`size-5 animate-spin` : chevronClass,
                })
              )
          )
        );
    })
  );
};
