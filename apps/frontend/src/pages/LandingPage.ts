import { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { ButtonLink, Icon, type Icon as IconShape, icons } from '@repo/ui';

import { appName } from '#domain/AppName';
import { fallbackReturnTo } from '#domain/ReturnTo';

const valueProps: ReadonlyArray<{
  readonly role: string;
  readonly title: string;
  readonly description: string;
  readonly icon: IconShape;
  readonly detailIcon: IconShape;
}> = [
  {
    role: 'Residentes',
    title: 'Acceden a su Apartamento',
    description:
      'Aceptan la Invitación y consultan los Apartamentos donde figuran como propietarios o arrendatarios.',
    icon: icons.Home,
    detailIcon: icons.KeyRound,
  },
  {
    role: 'Porteros',
    title: 'Entran a su Unidad residencial',
    description:
      'Usan el correo de la Invitación y eligen la unidad donde trabajan si tienen acceso a varias.',
    icon: icons.DoorOpen,
    detailIcon: icons.Shield,
  },
  {
    role: 'Administración',
    title: 'Gestiona la Unidad residencial',
    description:
      'Organiza los Apartamentos, invita a Residentes y Porteros y administra sus Membresías.',
    icon: icons.ShieldCheck,
    detailIcon: icons.Building2,
  },
];

const signInHref = AppRoute.SignIn.href({
  search: { returnTo: fallbackReturnTo },
});
const signUpHref = AppRoute.SignUp.href({
  search: { returnTo: fallbackReturnTo },
});

/**
 * `/`: the public front door, what Visit Pass does for each Rol and how to
 * get in. Signed in, it offers "Abrir la app" instead of the sign-in links.
 */
export const LandingPage = <M>(
  h: Html.H<M>,
  options: { readonly authenticated: boolean }
) =>
  h.div.class('flex min-h-dvh flex-col bg-background text-foreground').children(
    h.section
      .class('relative overflow-hidden bg-navy text-navy-foreground')
      .children(
        h.div
          .attr('aria-hidden', 'true')
          .class(
            'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,color-mix(in_oklch,var(--color-primary)_35%,transparent),transparent_45%),radial-gradient(circle_at_10%_90%,color-mix(in_oklch,var(--color-success)_18%,transparent),transparent_40%)]'
          ),
        h.div
          .class(
            'relative mx-auto flex max-w-6xl flex-col gap-12 px-6 pt-6 pb-16 sm:pb-24'
          )
          .children(
            h.header.class('flex items-center justify-between gap-4').children(
              h.div
                .class('flex items-center gap-3')
                .children(
                  h.span
                    .class(
                      'grid size-10 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm'
                    )
                    .children(
                      Icon(h, icons.ShieldCheck, { class: 'size-5.5' })
                    ),
                  h.span
                    .class('text-lg font-bold tracking-tight')
                    .children(appName)
                ),
              options.authenticated
                ? null
                : ButtonLink(h, {
                    href: signInHref,
                    variant: 'ghost',
                    class:
                      'text-navy-foreground hover:bg-white/10 hover:text-navy-foreground',
                  }).children('Iniciar sesión')
            ),
            h.div.class('flex max-w-3xl flex-col gap-6').children(
              h.p
                .class(
                  'flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-[0.08em] uppercase'
                )
                .children(
                  Icon(h, icons.ClipboardCheck, { class: 'size-3.5' }),
                  'Control de acceso de visitantes'
                ),
              h.h1
                .class(
                  'text-4xl font-bold tracking-tight text-balance sm:text-6xl'
                )
                .children(
                  'El control de acceso de tu Unidad residencial, en un solo lugar.'
                ),
              h.p
                .class('max-w-2xl text-lg text-balance opacity-80')
                .children(
                  'La administración organiza los Apartamentos e invita a cada persona. Residentes y Porteros entran con su propia cuenta.'
                ),
              h.div.class('flex flex-col gap-3 sm:flex-row').children(
                options.authenticated
                  ? [
                      ButtonLink(h, {
                        href: AppRoute.AppHome.href(),
                        variant: 'default',
                        size: 'lg',
                      }).children('Abrir la app', Icon(h, icons.ArrowRight)),
                    ]
                  : [
                      ButtonLink(h, {
                        href: signInHref,
                        variant: 'default',
                        size: 'lg',
                      }).children('Iniciar sesión', Icon(h, icons.ArrowRight)),
                      ButtonLink(h, {
                        href: signUpHref,
                        variant: 'outline',
                        size: 'lg',
                        class:
                          'border-white/25 bg-transparent text-navy-foreground hover:bg-white/10 hover:text-navy-foreground dark:bg-transparent',
                      }).children('Crear cuenta'),
                    ]
              ),
              options.authenticated
                ? null
                : h.p
                    .class('text-sm opacity-70')
                    .children(
                      '¿Te invitaron? Entra con el mismo correo al que llegó tu invitación y acéptala para activar tu Membresía.'
                    )
            )
          )
      ),
    h.main.class('mx-auto w-full max-w-6xl flex-1 px-6 py-16').children(
      h.h2.class('sr-only').children(`Qué hace ${appName} por cada Rol`),
      h.ul.class('grid gap-6 md:grid-cols-3').children(
        valueProps.map((prop) =>
          h.li
            .key(prop.role)
            .class(
              'flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xs'
            )
            .children(
              h.div.class('flex items-center justify-between').children(
                h.span
                  .class(
                    'grid size-12 place-items-center rounded-xl bg-secondary text-primary'
                  )
                  .children(Icon(h, prop.icon, { class: 'size-6' })),
                Icon(h, prop.detailIcon, {
                  class: 'size-5 text-muted-foreground',
                })
              ),
              h.div
                .class('flex flex-col gap-1.5')
                .children(
                  h.p
                    .class(
                      'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                    )
                    .children(prop.role),
                  h.h3.class('text-lg font-semibold').children(prop.title),
                  h.p
                    .class('text-sm text-muted-foreground')
                    .children(prop.description)
                )
            )
        )
      )
    ),
    h.footer
      .class('border-t')
      .children(
        h.div
          .class(
            'mx-auto flex max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between'
          )
          .children(
            h.p.children(
              `${appName} · Control de acceso para Unidades residenciales en Colombia.`
            )
          )
      )
  );
