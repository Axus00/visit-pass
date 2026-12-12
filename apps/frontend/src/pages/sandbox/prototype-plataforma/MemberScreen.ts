/*
 * PROTOTYPE, throwaway (#47): what a member of a Unidad en preparación sees
 * when they try to authorize a visit or start a Turno. A draws a band over
 * the page and disables the controls; B replaces each blocked control with a
 * locked card; C does both.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Badge, Button, Icon, Input, cn, icons, tw } from '@repo/ui';

import type { PrototypeVariant, StageMessage } from './model.ts';
import { BLOCKED_NOTICE } from './parts.ts';

type H = Html.H<StageMessage>;

const Band = (h: H) =>
  h.div
    .attr('role', 'status')
    .class(
      'flex items-start gap-2 border-b border-warning/40 bg-warning/15 px-4 py-2.5 text-xs leading-snug'
    )
    .children(
      Icon(h, icons.Info, { class: tw`mt-0.5 size-3.5 shrink-0` }),
      BLOCKED_NOTICE
    );

const Locked = (h: H, title: string) =>
  h.div
    .class(
      'flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-muted/60 px-4 py-5 text-center'
    )
    .children(
      h.span
        .class(
          'grid size-10 place-items-center rounded-full bg-background text-muted-foreground'
        )
        .children(Icon(h, icons.Lock, { class: tw`size-5` })),
      h.p.class('text-sm font-medium').children(title),
      h.p.class('text-xs text-muted-foreground').children(BLOCKED_NOTICE)
    );

const Phone = (
  h: H,
  title: string,
  subtitle: string,
  ...children: View.Children<StageMessage, never>
) =>
  h.div
    .class(
      'mx-auto flex h-[38rem] w-full max-w-[22rem] flex-col overflow-hidden rounded-[2rem] border-8 border-foreground/85 bg-background shadow-xl'
    )
    .children(
      h.header
        .class('flex items-center justify-between border-b px-4 py-3')
        .children(
          h.div.children(
            h.p.class('font-semibold').children(title),
            h.p.class('text-xs text-muted-foreground').children(subtitle)
          ),
          h.span
            .class(
              'grid size-8 place-items-center rounded-full bg-secondary text-xs font-semibold text-primary'
            )
            .children('LR')
        ),
      children
    );

const Resident = (h: H, style: 'band' | 'lock' | 'both') => {
  const showBand = style !== 'lock';
  const showLock = style !== 'band';
  const composer = showLock
    ? h.div
        .class('mt-auto p-3')
        .children(Locked(h, 'Autorizar visitas aún no está disponible'))
    : h.div
        .class('mt-auto flex flex-col gap-2 border-t bg-muted/30 p-3')
        .children(
          h.div
            .class('flex gap-1.5')
            .children(
              ['Mamá', 'Plomero', '+ Nuevo'].map((chip) =>
                h.span
                  .key(chip)
                  .class(
                    'rounded-full border px-2.5 py-1 text-xs text-muted-foreground opacity-50'
                  )
                  .children(chip)
              )
            ),
          h.div.class('flex gap-2').children(
            Input(h).attrs({
              disabled: '',
              placeholder: '¿A quién esperas hoy?',
            }),
            Button(h, { disabled: true }).children('Autorizar')
          )
        );
  return Phone(
    h,
    'Conjunto Los Almendros',
    'Residente · Torre 1 · 302',
    showBand && Band(h),
    h.div
      .class('flex flex-col gap-3 p-4')
      .children(
        h.div
          .class('flex gap-4 border-b text-sm')
          .children(
            h.span
              .class('border-b-2 border-primary pb-2 font-medium')
              .children('Hoy'),
            h.span.class('pb-2 text-muted-foreground').children('Historial'),
            h.span.class('pb-2 text-muted-foreground').children('Favoritos')
          ),
        h.p
          .class('py-8 text-center text-sm text-muted-foreground')
          .children('Sin Visitantes esperados hoy.')
      ),
    composer
  );
};

const Gatekeeper = (h: H, style: 'band' | 'lock' | 'both') => {
  const showBand = style !== 'lock';
  const showLock = style !== 'band';
  return Phone(
    h,
    'Conjunto Los Almendros',
    'Portero',
    showBand && Band(h),
    h.div
      .class('flex flex-1 flex-col gap-3 p-4')
      .children(
        h.div
          .class('flex justify-end')
          .children(
            Badge(h, { variant: 'destructive' }).children('● Sin turno')
          ),
        showLock
          ? Locked(h, 'Iniciar turno aún no está disponible')
          : h.div
              .class(
                'flex flex-col items-center gap-3 rounded-2xl border p-5 text-center'
              )
              .children(
                h.p.class('font-medium').children('Sin turno abierto'),
                Button(h, { disabled: true, class: tw`w-full` }).children(
                  'Iniciar turno'
                )
              ),
        h.div
          .class(
            'flex items-center gap-3 rounded-2xl bg-muted p-4 text-muted-foreground'
          )
          .children(
            Icon(h, icons.Lock, { class: tw`size-5` }),
            h.div.children(
              h.p.class('font-medium').children('Escanear Pase'),
              h.p.class('text-xs').children('Bloqueado: unidad en preparación')
            )
          ),
        h.p
          .class('mt-auto text-center text-xs text-muted-foreground')
          .children('Registro manual · Visitantes dentro (deshabilitados)')
      )
  );
};

const Administrator = (h: H, style: 'band' | 'lock' | 'both') =>
  h.div
    .class(
      'flex w-full flex-col overflow-hidden rounded-xl border bg-background shadow-sm'
    )
    .children(
      h.header
        .class('flex items-center gap-3 border-b px-4 py-3')
        .children(
          h.span
            .class(
              'grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'
            )
            .children(Icon(h, icons.ShieldCheck, { class: tw`size-4` })),
          h.div.children(
            h.p
              .class('text-sm font-semibold')
              .children('Conjunto Los Almendros'),
            h.p.class('text-xs text-muted-foreground').children('Administrador')
          )
        ),
      Band(h),
      h.div.class('grid grid-cols-2 gap-2 p-4 text-sm sm:grid-cols-4').children(
        [
          ['Membresías', true],
          ['Apartamentos', true],
          ['Turnos', false],
          ['Visitas', false],
        ].map(([label, enabled]) =>
          h.div
            .key(String(label))
            .class(
              cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2',
                enabled !== true && 'bg-muted text-muted-foreground'
              )
            )
            .children(
              Icon(h, enabled === true ? icons.Check : icons.Lock, {
                class: tw`size-4`,
              }),
              String(label)
            )
        )
      ),
      h.p
        .class('px-4 pb-4 text-xs text-muted-foreground')
        .children(
          style === 'lock'
            ? 'El Administrador ve la banda igual: es quien prepara la unidad.'
            : 'En preparación sí se cargan Apartamentos e invitan Membresías.'
        )
    );

export const MemberScreen = (
  h: H,
  options: { readonly variant: PrototypeVariant }
) => {
  const style = { A: 'band', B: 'lock', C: 'both' } as const;
  const current = style[options.variant];
  const label = {
    band: 'A · Banda arriba y controles deshabilitados',
    lock: 'B · Candado en lugar de cada control bloqueado',
    both: 'C · Banda y candado',
  }[current];
  return h.div
    .class('min-h-dvh bg-muted/40 px-4 pt-8 pb-32 text-foreground sm:px-6')
    .children(
      h.div
        .class('mx-auto flex max-w-6xl flex-col gap-8')
        .children(
          h.header.children(
            h.p
              .class(
                'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
              )
              .children('Miembro de una Unidad en preparación'),
            h.h1.class('text-2xl font-semibold tracking-tight').children(label),
            h.p
              .class('max-w-2xl text-sm text-muted-foreground')
              .children(
                'Todos los miembros ven el aviso. El compositor del Residente y "Iniciar turno" del Portero quedan deshabilitados hasta que el Superadmin habilite la operación.'
              )
          ),
          Administrator(h, current),
          h.div
            .class('grid gap-8 md:grid-cols-2')
            .children(Resident(h, current), Gatekeeper(h, current))
        )
    );
};
