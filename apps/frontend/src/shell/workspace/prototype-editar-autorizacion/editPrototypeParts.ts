/**
 * PROTOTYPE (throwaway): pieces every variant shares, drawn with the
 * Residente mockup's palette (`panel_del_residente`, «Secure Access Logic»).
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Icon, cn, icons, tw } from '@repo/ui';

import { type DraftField, Msg } from './EditPrototypeMessage.ts';
import {
  type Authorization,
  type Pass,
  type VisitType,
  WEEKDAY_LETTERS,
  WEEKDAY_NAMES,
  WEEK_ORDER,
  addDays,
  formatTime,
  hasEntered,
  isInside,
} from './editPrototypeData.ts';

type H = Html.H<Msg>;

/** The mockup palette, kept as literal classes. */
export const ui = {
  page: tw`bg-[#f8f9ff] text-[#0b1c30]`,
  card: tw`rounded-2xl border border-[#c6c6cd] bg-white shadow-sm`,
  label: tw`block text-sm font-medium text-[#45464d]`,
  input: tw`h-11 w-full rounded-lg border border-[#c6c6cd] bg-[#f8f9ff] px-4 text-base text-[#0b1c30] placeholder:text-[#76777d] focus:ring-2 focus:ring-[#0051d5] focus:outline-none disabled:cursor-not-allowed disabled:border-dashed disabled:bg-[#eef0f6] disabled:text-[#76777d]`,
  primaryButton: tw`flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-black text-sm font-medium text-white transition-all active:scale-[0.98] disabled:opacity-40`,
  actionButton: tw`flex h-12 items-center justify-center gap-2 rounded-lg bg-[#0051d5] px-5 text-sm font-medium text-white transition-all active:scale-[0.98] disabled:opacity-40`,
  ghostButton: tw`flex h-11 items-center justify-center gap-2 rounded-lg border border-[#c6c6cd] bg-white px-4 text-sm font-medium text-[#0b1c30] transition-all active:scale-[0.98] disabled:opacity-40`,
  dangerButton: tw`flex h-11 items-center justify-center gap-2 rounded-lg border border-[#ffdad6] bg-white px-4 text-sm font-medium text-[#ba1a1a] transition-all active:scale-[0.98]`,
  pillAction: tw`rounded-full bg-[#0051d5]/10 px-3 py-1 text-xs font-semibold tracking-wide text-[#0051d5] transition-all hover:bg-[#0051d5] hover:text-white disabled:opacity-40`,
  muted: tw`text-[#76777d]`,
  title: tw`text-lg font-semibold text-[#0b1c30]`,
  overline: tw`text-xs font-semibold tracking-wider text-[#45464d] uppercase`,
};

export const TYPE_ICONS: Record<VisitType, Icon> = {
  temporal: icons.Timer,
  evento: icons.PartyPopper,
  servicio: icons.HardHat,
};

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

export const Avatar = (h: H, name: string, className = '') =>
  h.span
    .attr('aria-hidden', 'true')
    .class(
      cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-[#dce9ff] text-xs font-semibold text-[#0051d5]',
        className
      )
    )
    .children(initials(name));

export const StatusChip = (
  h: H,
  tone: 'green' | 'amber' | 'blue' | 'gray' | 'red',
  label: string
) =>
  h.span
    .class(
      cn(
        'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase',
        tone === 'green' && 'bg-green-100 text-green-700',
        tone === 'amber' && 'bg-amber-100 text-amber-800',
        tone === 'blue' && 'bg-[#dce9ff] text-[#0051d5]',
        tone === 'gray' && 'bg-[#e5e8f0] text-[#45464d]',
        tone === 'red' && 'bg-[#ffdad6] text-[#93000a]'
      )
    )
    .children(label);

/** A guest's Pase in one chip: dentro, salió, enviado, sin enviar, cancelado. */
export const PassChip = (h: H, p: Pass) => {
  if (p.cancelled) return StatusChip(h, 'red', 'Cancelado');
  if (isInside(p)) return StatusChip(h, 'green', 'Dentro');
  if (hasEntered(p)) return StatusChip(h, 'gray', 'Salió');
  return p.sent
    ? StatusChip(h, 'blue', 'Enviado')
    : StatusChip(h, 'amber', 'Sin enviar');
};

export const passLine = (p: Pass) => {
  if (p.cancelled) return 'Pase cancelado';
  if (isInside(p)) return `Entró ${formatTime(p.entryAt ?? '')}`;
  if (hasEntered(p))
    return `${formatTime(p.entryAt ?? '')} → ${formatTime(p.exitAt ?? '')}`;
  return p.code;
};

/** Why something can't be edited, next to it. */
export const LockNote = (h: H, text: string, className = '') =>
  h.p
    .class(
      cn(
        'flex items-start gap-1.5 text-xs leading-snug text-[#45464d]',
        className
      )
    )
    .children(
      Icon(h, icons.Lock, { class: tw`mt-0.5 size-3.5 shrink-0` }),
      h.span(text)
    );

export const Banner = (
  h: H,
  tone: 'info' | 'warning' | 'error',
  text: string
) =>
  h.p
    .attr('role', tone === 'error' ? 'alert' : 'status')
    .class(
      cn(
        'flex items-start gap-2 rounded-lg px-3 py-2 text-sm',
        tone === 'info' && 'bg-[#316bf3]/10 text-[#003ea8]',
        tone === 'warning' && 'bg-amber-50 text-amber-900',
        tone === 'error' && 'bg-[#ffdad6] text-[#93000a]'
      )
    )
    .children(
      Icon(h, tone === 'info' ? icons.Info : icons.TriangleAlert, {
        class: tw`mt-0.5 size-4 shrink-0`,
      }),
      h.span(text)
    );

/** Bottom sheet with the mockup's modal look; `onClose` on the backdrop and ✕. */
export const Sheet = (
  h: H,
  options: {
    readonly title: string;
    readonly subtitle?: string;
    readonly onClose: Msg;
    readonly z?: string;
  },
  ...children: View.Children<Msg, never>
) =>
  h.div
    .class(
      cn('fixed inset-0 flex items-end justify-center', options.z ?? 'z-50')
    )
    .children(
      h.button
        .attrs({ type: 'button', 'aria-label': 'Cerrar' })
        .class('absolute inset-0 bg-[#0b1c30]/45')
        .on('click', options.onClose),
      h.section
        .attrs({ role: 'dialog', 'aria-modal': 'true' })
        .class(
          'relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white text-[#0b1c30] shadow-2xl'
        )
        .children(
          h.div
            .class(
              'sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#c6c6cd] bg-white px-6 py-4'
            )
            .children(
              h.div
                .class('min-w-0')
                .children(
                  h.h2(options.title).class(ui.title),
                  options.subtitle !== undefined &&
                    h.p(options.subtitle).class('text-xs text-[#76777d]')
                ),
              h.button
                .attrs({ type: 'button', 'aria-label': 'Cerrar' })
                .class('mt-0.5 text-[#76777d]')
                .on('click', options.onClose)
                .children(Icon(h, icons.X, { class: tw`size-5` }))
            ),
          h.div
            .class('space-y-4 p-6 pb-[calc(5rem+env(safe-area-inset-bottom))]')
            .children(...children)
        )
    );

export const FieldLabel = (h: H, text: string, locked = false) =>
  h.span
    .class(cn(ui.label, 'flex items-center gap-1.5'))
    .children(
      text,
      locked && Icon(h, icons.Lock, { class: tw`size-3.5 text-[#76777d]` })
    );

export const TextField = (
  h: H,
  options: {
    readonly label: string;
    readonly field: DraftField;
    readonly value: string;
    readonly placeholder?: string;
    readonly lock?: string | null;
    readonly numeric?: boolean;
  }
) => {
  const locked = options.lock !== undefined && options.lock !== null;
  return h.label.class('block space-y-2').children(
    FieldLabel(h, options.label, locked),
    h.input
      .attrs({
        type: 'text',
        placeholder: options.placeholder,
        inputmode: options.numeric === true ? 'numeric' : undefined,
      })
      .disabled(locked)
      .class(ui.input)
      .value(options.value)
      .on('input', ({ value }) =>
        Msg.ChangedField({ field: options.field, value })
      ),
    locked && options.lock !== '' && LockNote(h, options.lock ?? '')
  );
};

export const DateField = (
  h: H,
  options: {
    readonly label: string;
    readonly field: 'startDate' | 'endDate';
    readonly value: string;
    readonly min: string;
    readonly max: string;
    readonly lock?: string | null;
  }
) => {
  const locked = options.lock !== undefined && options.lock !== null;
  return h.label.class('block space-y-2').children(
    FieldLabel(h, options.label, locked),
    h.input
      .attrs({
        type: 'date',
        min: options.min,
        max: options.max,
      })
      .disabled(locked)
      .class(cn(ui.input, 'px-3'))
      .value(options.value)
      .on('input', ({ value }) =>
        Msg.ChangedField({ field: options.field, value })
      ),
    locked && options.lock !== '' && LockNote(h, options.lock ?? '')
  );
};

export const WeekdayPicker = (h: H, weekdays: ReadonlyArray<number>) =>
  h.div.class('space-y-2').children(
    FieldLabel(h, 'Días permitidos'),
    h.div.class('flex justify-between gap-1').children(
      WEEK_ORDER.map((day) => {
        const isOn = weekdays.includes(day);
        return h.button
          .attrs({
            type: 'button',
            'aria-pressed': isOn ? 'true' : 'false',
            'aria-label': WEEKDAY_NAMES[day],
          })
          .class(
            cn(
              'size-10 rounded-full text-sm font-semibold transition-all',
              isOn
                ? 'bg-[#0051d5] text-white'
                : 'border border-[#c6c6cd] text-[#45464d]'
            )
          )
          .on('click', Msg.ToggledWeekday({ day }))
          .children(WEEKDAY_LETTERS[day] ?? '');
      })
    )
  );

/** Date limits of #8 for the edit form. */
export const dateLimits = (auth: Authorization, today: string) => ({
  startMin: today,
  startMax: auth.type === 'servicio' ? addDays(today, 365) : addDays(today, 90),
  endMin: today,
  endMax: addDays(auth.startDate, 365),
});

/** Rows for guests added in this edit, plus the «+ Invitado» and Favoritos chips. */
export const NewGuestRows = (
  h: H,
  guests: ReadonlyArray<{
    passId: string | null;
    name: string;
    document: string;
  }>,
  takenNames: ReadonlyArray<string>,
  favorites: ReadonlyArray<{ name: string; document: string }>
) =>
  h.div.class('space-y-2').children(
    guests.map(
      (guest, index) =>
        guest.passId === null &&
        h.div.class('flex items-center gap-2').children(
          h.span
            .class(
              'shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700 uppercase'
            )
            .children('Nuevo'),
          h.input
            .attrs({ type: 'text', placeholder: 'Nombre' })
            .class(cn(ui.input, 'min-w-0 flex-[3] px-3'))
            .value(guest.name)
            .on('input', ({ value }) =>
              Msg.ChangedGuest({ index, field: 'name', value })
            ),
          h.input
            .attrs({
              type: 'text',
              placeholder: 'Doc. (opc.)',
              inputmode: 'numeric',
            })
            .class(cn(ui.input, 'min-w-0 flex-[2] px-3'))
            .value(guest.document)
            .on('input', ({ value }) =>
              Msg.ChangedGuest({ index, field: 'document', value })
            ),
          h.button
            .attrs({ type: 'button', 'aria-label': 'Quitar fila' })
            .class('shrink-0 text-[#76777d]')
            .on('click', Msg.RemovedGuestRow({ index }))
            .children(Icon(h, icons.X, { class: tw`size-4` }))
        )
    ),
    h.div.class('flex flex-wrap gap-2 pt-1').children(
      h.button
        .attrs({ type: 'button' })
        .class(
          'flex items-center gap-1 rounded-full border border-dashed border-[#0051d5] px-3 py-1 text-xs font-medium text-[#0051d5]'
        )
        .on('click', Msg.AddedGuestRow())
        .children(Icon(h, icons.Plus, { class: tw`size-3` }), 'Invitado'),
      favorites
        .filter(
          (f) =>
            !takenNames.includes(f.name) &&
            !guests.some((g) => g.name === f.name)
        )
        .map((f) =>
          h.button
            .attrs({ type: 'button' })
            .class(
              'rounded-full bg-[#eff4ff] px-3 py-1 text-xs font-medium text-[#0b1c30]'
            )
            .on(
              'click',
              Msg.AddedFavorite({ name: f.name, document: f.document })
            )
            .children(`+ ${f.name.split(' ')[0] ?? f.name}`)
        )
    )
  );

/** A QR-looking grid from the code (not a real QR). */
export const FakeQr = (h: H, seed: string) => {
  const size = 21;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const next = () => {
    hash = (hash * 1_103_515_245 + 12_345) >>> 0;
    return (hash >>> 16) % 2 === 0;
  };
  const finder = (x: number, y: number) => {
    const fx = x >= size - 7 ? x - (size - 7) : x;
    const fy = y >= size - 7 ? y - (size - 7) : y;
    const inFinder =
      (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
    if (!inFinder) return null;
    const ring = Math.max(Math.abs(fx - 3), Math.abs(fy - 3));
    return ring !== 2;
  };
  const cells = Array.from({ length: size * size }, (_, i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    return finder(x, y) ?? next();
  });
  return h.div
    .attr('aria-hidden', 'true')
    .class('grid size-44 bg-white p-1')
    .style({ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` })
    .children(
      cells.map((on) => h.span.class(on ? 'bg-[#0b1c30]' : 'bg-white'))
    );
};
