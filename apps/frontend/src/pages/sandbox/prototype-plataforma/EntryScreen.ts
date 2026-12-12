/*
 * PROTOTYPE, throwaway (#47): how a Superadmin reaches `/plataforma`. Without
 * Membresías there are two options for `/app`; with Membresías the user menu
 * gains "Plataforma"; anyone else gets No encontrado.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Badge, Card, Icon, cn, icons, menuClasses, tw } from '@repo/ui';

import { InitialsAvatar } from '#common/components/PageParts';
import { BrandMark } from '#shell/components/Brand';

import { FAKE_SUPERADMIN, type StageMessage } from './model.ts';

type H = Html.H<StageMessage>;

/** A drawing of the avatar: the real one is a keyed kit component. */
const StaticAvatar = (h: H) =>
  InitialsAvatar(h, { initials: 'SG', class: tw`size-8 text-xs` });

const BrowserFrame = (
  h: H,
  url: string,
  ...children: View.Children<StageMessage, never>
) =>
  h.div
    .class(
      'flex flex-col overflow-hidden rounded-xl border bg-background shadow-sm'
    )
    .children(
      h.div
        .class('flex items-center gap-2 border-b bg-muted/60 px-3 py-2')
        .children(
          h.span.class('size-2.5 rounded-full bg-foreground/15'),
          h.span.class('size-2.5 rounded-full bg-foreground/15'),
          h.span
            .class(
              'ml-2 flex-1 truncate rounded-md bg-background px-2 py-0.5 font-mono text-xs text-muted-foreground'
            )
            .children(url)
        ),
      children
    );

const NavyBar = (h: H, subtitle?: string) =>
  h.div
    .class(
      'flex items-center justify-between bg-navy px-4 py-3 text-navy-foreground'
    )
    .children(
      BrandMark(h, { subtitle: subtitle ?? 'Control de acceso' }),
      StaticAvatar(h)
    );

const Option = (
  h: H,
  title: string,
  description: string,
  frame: View.Input<StageMessage>
) =>
  h.div
    .class('flex flex-col gap-3')
    .children(
      h.div.children(
        h.p.class('font-medium').children(title),
        h.p.class('text-sm text-muted-foreground').children(description)
      ),
      frame
    );

const StaticMenu = (h: H) => {
  const item = (icon: Icon, label: string, highlighted = false) =>
    h.div
      .class(
        cn(menuClasses.item, highlighted && 'bg-accent text-accent-foreground')
      )
      .children(Icon(h, icon), h.span.class('flex-1').children(label));
  return h.div
    .class(
      'w-64 rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10'
    )
    .children(
      h.div
        .class('px-2 py-2')
        .children(
          h.p.class('text-sm font-medium').children('Sofía Gómez'),
          h.p
            .class('text-sm text-muted-foreground')
            .children(FAKE_SUPERADMIN.email)
        ),
      h.div.class(menuClasses.separator),
      item(icons.Building2, 'Plataforma', true),
      item(icons.UserRound, 'Mi perfil'),
      h.div.class(menuClasses.separator),
      h.p.class(menuClasses.groupLabel).children('Apariencia'),
      item(icons.Sun, 'Claro'),
      item(icons.Moon, 'Oscuro'),
      item(icons.Monitor, 'Sistema'),
      h.div.class(menuClasses.separator),
      item(icons.LogOut, 'Cerrar sesión')
    );
};

export const EntryScreen = (h: H) =>
  h.div
    .class('min-h-dvh bg-muted/40 px-4 pt-8 pb-32 text-foreground sm:px-6')
    .children(
      h.div.class('mx-auto flex max-w-6xl flex-col gap-10').children(
        h.header.children(
          h.p
            .class(
              'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
            )
            .children('Entrada a /plataforma'),
          h.h1
            .class('text-2xl font-semibold tracking-tight')
            .children('Cómo llega el Superadmin')
        ),
        h.section.class('flex flex-col gap-4').children(
          h.h2
            .class('text-lg font-semibold')
            .children('1. Superadmin sin Membresías abre /app'),
          h.div.class('grid gap-6 lg:grid-cols-2').children(
            Option(
              h,
              'Opción 1 · Redirige a /plataforma',
              'Al iniciar sesión, /app lo reemplaza por /plataforma sin pantalla intermedia. Si luego recibe una Membresía, vuelve a ver "Tus Unidades residenciales".',
              BrowserFrame(
                h,
                '/app  →  /plataforma',
                NavyBar(h, 'Plataforma · Superadmin'),
                h.div
                  .class('flex flex-col gap-2 p-5')
                  .children(
                    h.p
                      .class('text-lg font-semibold')
                      .children('Unidades residenciales'),
                    h.div.class('h-3 w-2/3 rounded bg-muted'),
                    h.div.class('h-3 w-1/2 rounded bg-muted')
                  )
              )
            ),
            Option(
              h,
              'Opción 2 · Tarjeta en "Tu acceso"',
              'La pantalla "Sin Unidades residenciales" muestra primero la tarjeta Plataforma. Un clic más, pero el Superadmin ve también que no tiene Membresías.',
              BrowserFrame(
                h,
                '/app',
                NavyBar(h),
                h.div.class('flex flex-col gap-4 p-5').children(
                  h.p.class('text-xl font-semibold').children('Tu acceso'),
                  Card(h, {
                    class: tw`flex-row items-center gap-4 px-5 py-4 ring-primary/30`,
                  }).children(
                    h.span
                      .class(
                        'grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground'
                      )
                      .children(
                        Icon(h, icons.Building2, { class: tw`size-5` })
                      ),
                    h.div
                      .class('flex-1')
                      .children(
                        h.p
                          .class(
                            'text-xs font-semibold tracking-wide text-muted-foreground uppercase'
                          )
                          .children('Superadmin'),
                        h.p.class('font-semibold').children('Plataforma'),
                        h.p
                          .class('text-sm text-muted-foreground')
                          .children('Crea y habilita Unidades residenciales.')
                      ),
                    Icon(h, icons.ChevronRight, {
                      class: tw`size-5 text-muted-foreground`,
                    })
                  ),
                  h.p
                    .class('text-sm text-muted-foreground')
                    .children(
                      'No tienes Membresías en ninguna Unidad residencial.'
                    )
                )
              )
            )
          )
        ),
        h.section
          .class('grid gap-6 lg:grid-cols-2')
          .children(
            h.div
              .class('flex flex-col gap-4')
              .children(
                h.h2
                  .class('text-lg font-semibold')
                  .children('2. Superadmin con Membresías'),
                h.p
                  .class('text-sm text-muted-foreground')
                  .children(
                    'Entra a /app como cualquier miembro. "Plataforma" aparece en el menú de usuario, solo para el Superadmin. Dentro de /plataforma, el mismo menú ofrece "Mis Unidades residenciales" para volver.'
                  ),
                h.div
                  .class('flex items-start gap-4')
                  .children(
                    h.div
                      .class('flex flex-col items-end gap-2')
                      .children(StaticAvatar(h), StaticMenu(h))
                  )
              ),
            h.div
              .class('flex flex-col gap-4')
              .children(
                h.h2
                  .class('text-lg font-semibold')
                  .children('3. Cualquier otro Usuario'),
                h.p
                  .class('text-sm text-muted-foreground')
                  .children(
                    '/plataforma responde "No encontrado", igual que una ruta que no existe: no revela que la plataforma está ahí.'
                  ),
                BrowserFrame(
                  h,
                  '/plataforma',
                  h.div
                    .class('flex flex-col items-center gap-2 p-10 text-center')
                    .children(
                      Badge(h, { variant: 'outline' }).children('404'),
                      h.p
                        .class('font-semibold')
                        .children('No encontramos esta página'),
                      h.p
                        .class('text-sm text-muted-foreground')
                        .children('Vuelve al inicio.')
                    )
                )
              )
          )
      )
    );
