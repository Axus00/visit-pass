/**
 * PROTOTYPE (throwaway). Variant B — «Ficha de la Autorización»: «⋯» opens a
 * full-screen page of the Autorización, made of cards (Cuándo, Visitante or
 * Invitados, Pase). Each card edits in place with its own Guardar, or shows
 * a lock with its reason instead of «Editar». An Evento's guests act one by
 * one and at once: Enviar, editar, quitar (with confirmation) and «Agregar».
 * Cancelling lives at the bottom with what it will do.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Icon, cn, icons, tw } from '@repo/ui';

import { type EditPrototypeModel, Msg } from './EditPrototypeMessage.ts';
import {
  APARTMENT,
  type Authorization,
  type Draft,
  FAVORITES,
  TYPE_LABELS,
  TYPE_LOCK,
  cancelConsequences,
  closedReason,
  dateError,
  describeWeekdays,
  formatLongDay,
  hasEntered,
  livePasses,
  removeLockReason,
  startLockReason,
  stateOf,
  titleOf,
  validityOf,
  visitorLockReason,
} from './editPrototypeData.ts';
import {
  Avatar,
  Banner,
  DateField,
  LockNote,
  NewGuestRows,
  PassChip,
  StatusChip,
  TYPE_ICONS,
  TextField,
  WeekdayPicker,
  dateLimits,
  passLine,
  ui,
} from './editPrototypeParts.ts';

type H = Html.H<Msg>;

const EditLink = (h: H, id: string, part: string, label = 'Editar') =>
  h.button
    .attrs({ type: 'button' })
    .class('flex items-center gap-1 text-sm font-semibold text-[#0051d5]')
    .on('click', Msg.StartedEdit({ id, part }))
    .children(Icon(h, icons.Pencil, { class: tw`size-3.5` }), label);

const CardShell = (
  h: H,
  title: string,
  action: View.Children<Msg, never>[number],
  ...body: ReadonlyArray<
    View.Children<Msg, never>[number] | View.Children<Msg, never>
  >
) =>
  h.section
    .class(cn(ui.card, 'overflow-hidden'))
    .children(
      h.div
        .class(
          'flex items-center justify-between gap-3 border-b border-[#e5e8f0] px-5 py-3'
        )
        .children(h.h3(title).class(ui.overline), action),
      h.div.class('space-y-3 px-5 py-4').children(...body)
    );

const Row = (h: H, label: string, value: string) =>
  h.div
    .class('flex items-baseline justify-between gap-4 text-sm')
    .children(
      h.span(label).class('text-[#76777d]'),
      h.span(value).class('text-right font-medium')
    );

const SaveRow = (h: H, label = 'Guardar') =>
  h.div
    .class('grid grid-cols-2 gap-3 pt-1')
    .children(
      h.button
        .attrs({ type: 'button' })
        .class(ui.ghostButton)
        .on('click', Msg.CancelledEdit())
        .children('Descartar'),
      h.button
        .attrs({ type: 'button' })
        .class(cn(ui.actionButton, 'h-11'))
        .on('click', Msg.SavedEdit())
        .children(label)
    );

const DraftError = (h: H, draft: Draft, live: string | null) => {
  const text = draft.error ?? live;
  return text !== null && Banner(h, 'error', text);
};

const WhenCard = (
  h: H,
  auth: Authorization,
  draft: Draft | null,
  today: string,
  closed: string | null
) => {
  const isEditing = draft?.part === 'dates';
  const startLock = startLockReason(auth, today);
  const isLocked =
    closed !== null || (auth.type !== 'servicio' && startLock !== null);
  const limits = dateLimits(auth, today);
  const action =
    closed !== null || isEditing
      ? null
      : auth.type !== 'servicio' && startLock !== null
        ? auth.type === 'evento'
          ? EditLink(h, auth.id, 'dates', 'Nombre')
          : h.span
              .class('text-[#c6c6cd]')
              .children(Icon(h, icons.Lock, { class: tw`size-4` }))
        : EditLink(h, auth.id, 'dates');
  if (!isEditing || draft === null)
    return CardShell(
      h,
      'Cuándo',
      action,
      auth.type === 'evento' &&
        Row(h, 'Evento', auth.eventName || 'Sin nombre'),
      auth.type === 'servicio'
        ? [
            Row(h, 'Desde', formatLongDay(auth.startDate)),
            Row(h, 'Hasta', formatLongDay(auth.endDate)),
            Row(h, 'Días', describeWeekdays(auth.weekdays)),
          ]
        : Row(h, 'Día', `${formatLongDay(auth.startDate)} · todo el día`),
      isLocked &&
        closed === null &&
        startLock !== null &&
        LockNote(h, startLock),
      auth.type === 'servicio' &&
        closed === null &&
        startLock !== null &&
        LockNote(h, startLock)
    );
  const live = dateError(auth, draft, today);
  return CardShell(
    h,
    'Cuándo',
    null,
    auth.type === 'evento' &&
      TextField(h, {
        label: 'Nombre del evento (opcional)',
        field: 'eventName',
        value: draft.eventName,
      }),
    auth.type === 'servicio'
      ? [
          h.div.class('grid grid-cols-2 gap-3').children(
            DateField(h, {
              label: 'Desde',
              field: 'startDate',
              value: draft.startDate,
              min: limits.startMin,
              max: limits.startMax,
              lock: startLock === null ? null : '',
            }),
            DateField(h, {
              label: 'Hasta',
              field: 'endDate',
              value: draft.endDate,
              min: limits.endMin,
              max: limits.endMax,
            })
          ),
          startLock !== null && LockNote(h, startLock),
          WeekdayPicker(h, draft.weekdays),
        ]
      : DateField(h, {
          label: 'Día',
          field: 'startDate',
          value: draft.startDate,
          min: limits.startMin,
          max: limits.startMax,
          lock: startLock,
        }),
    h.p
      .class('text-xs text-[#45464d]')
      .children('El enlace del Pase no cambia: mostrará la fecha nueva.'),
    DraftError(h, draft, live),
    SaveRow(h)
  );
};

const VisitorCard = (
  h: H,
  auth: Authorization,
  draft: Draft | null,
  today: string,
  closed: string | null
) => {
  const p = auth.passes[0];
  if (p === undefined) return null;
  const lock = visitorLockReason(p, today);
  const isEditing = draft?.part === 'visitor';
  if (!isEditing || draft === null)
    return CardShell(
      h,
      'Visitante',
      closed === null &&
        (lock === null
          ? EditLink(h, auth.id, 'visitor')
          : h.span
              .class('text-[#c6c6cd]')
              .children(Icon(h, icons.Lock, { class: tw`size-4` }))),
      h.div
        .class('flex items-center gap-3')
        .children(
          Avatar(h, p.name),
          h.div
            .class('min-w-0 flex-1')
            .children(
              h.p(p.name).class('truncate font-medium'),
              h
                .p(
                  p.document === ''
                    ? 'Sin documento: lo completa el Portero'
                    : `Documento ${p.document}`
                )
                .class('text-xs text-[#76777d]')
            ),
          PassChip(h, p)
        ),
      closed === null && lock !== null && LockNote(h, lock)
    );
  return CardShell(
    h,
    'Visitante',
    null,
    TextField(h, {
      label: 'Nombre',
      field: 'name',
      value: lock === null ? draft.name : p.name,
      lock,
    }),
    TextField(h, {
      label: 'Documento (Opcional)',
      field: 'document',
      value: lock === null ? draft.document : p.document,
      placeholder: 'Cédula',
      numeric: true,
      lock: lock === null ? null : '',
    }),
    h.p
      .class('text-xs text-[#45464d]')
      .children(
        'Corrige errores de escritura. Si viene otra persona, cancela y autoriza a la nueva.'
      ),
    DraftError(h, draft, null),
    SaveRow(h)
  );
};

const GuestsCard = (
  h: H,
  auth: Authorization,
  draft: Draft | null,
  today: string,
  closed: string | null
) => {
  const live = livePasses(auth);
  const cancelled = auth.passes.filter((p) => p.cancelled);
  const isAdding = draft?.part === 'add';
  const unsent = live.filter((p) => !p.sent && !hasEntered(p));
  return CardShell(
    h,
    `Invitados · ${live.length}`,
    closed === null && !isAdding && EditLink(h, auth.id, 'add', 'Agregar'),
    unsent.length > 0 &&
      closed === null &&
      Banner(
        h,
        'warning',
        `${unsent.length} invitado${unsent.length > 1 ? 's' : ''} aún no tiene${unsent.length > 1 ? 'n' : ''} su Pase.`
      ),
    h.ul.class('-mx-5 divide-y divide-[#e5e8f0]').children(
      live.map((p) => {
        const isEditingGuest = draft?.part === `guest:${p.id}`;
        const removeLock = removeLockReason(auth, p);
        const visitorLock = visitorLockReason(p, today);
        if (isEditingGuest && draft !== null)
          return h.li.class('space-y-3 bg-[#f8f9ff] px-5 py-3').children(
            TextField(h, {
              label: 'Nombre',
              field: 'name',
              value: visitorLock === null ? draft.name : p.name,
              lock: visitorLock,
            }),
            TextField(h, {
              label: 'Documento (Opcional)',
              field: 'document',
              value: visitorLock === null ? draft.document : p.document,
              numeric: true,
              lock: visitorLock === null ? null : '',
            }),
            DraftError(h, draft, null),
            SaveRow(h)
          );
        return h.li.class('flex items-center gap-3 px-5 py-3').children(
          Avatar(h, p.name, 'size-9'),
          h.div
            .class('min-w-0 flex-1')
            .children(
              h.p(p.name).class('truncate text-sm font-medium'),
              h.div
                .class('flex items-center gap-1.5')
                .children(
                  h.span(passLine(p)).class('truncate text-xs text-[#76777d]'),
                  PassChip(h, p)
                )
            ),
          closed === null &&
            (hasEntered(p)
              ? h.span
                  .attrs({ title: visitorLock ?? '' })
                  .class('grid size-8 place-items-center text-[#c6c6cd]')
                  .children(Icon(h, icons.Lock, { class: tw`size-4` }))
              : h.div.class('flex shrink-0 items-center gap-0.5').children(
                  h.button
                    .attrs({ type: 'button' })
                    .class(ui.pillAction)
                    .on('click', Msg.SentPass({ passId: p.id }))
                    .children(p.sent ? 'Reenviar' : 'Enviar'),
                  h.button
                    .attrs({
                      type: 'button',
                      'aria-label': `Editar a ${p.name}`,
                    })
                    .class(
                      'grid size-8 place-items-center rounded-full text-[#45464d] hover:bg-[#eff4ff]'
                    )
                    .on(
                      'click',
                      Msg.StartedEdit({ id: auth.id, part: `guest:${p.id}` })
                    )
                    .children(Icon(h, icons.Pencil, { class: tw`size-4` })),
                  removeLock === null
                    ? h.button
                        .attrs({
                          type: 'button',
                          'aria-label': `Quitar a ${p.name}`,
                        })
                        .class(
                          'grid size-8 place-items-center rounded-full text-[#ba1a1a] hover:bg-[#ffdad6]'
                        )
                        .on(
                          'click',
                          Msg.AskedRemove({ authId: auth.id, passId: p.id })
                        )
                        .children(Icon(h, icons.Trash2, { class: tw`size-4` }))
                    : h.span
                        .attrs({ title: removeLock })
                        .class('grid size-8 place-items-center text-[#c6c6cd]')
                        .children(Icon(h, icons.Lock, { class: tw`size-4` }))
                ))
        );
      })
    ),
    live.some(hasEntered) &&
      closed === null &&
      LockNote(
        h,
        'Quien ya entró no se quita ni se edita: su Visita queda en el Historial.'
      ),
    isAdding &&
      draft !== null &&
      h.div
        .class(
          'space-y-3 rounded-lg border border-dashed border-[#0051d5]/50 bg-[#eff4ff]/50 p-3'
        )
        .children(
          h.p('Agregar invitados').class('text-sm font-semibold'),
          NewGuestRows(
            h,
            draft.guests,
            live.map((p) => p.name),
            FAVORITES
          ),
          DraftError(h, draft, null),
          SaveRow(h, 'Agregar y enviar')
        ),
    cancelled.length > 0 &&
      h.details
        .class('text-xs text-[#76777d]')
        .children(
          h
            .summary(`Quitados (${cancelled.length})`)
            .class('cursor-pointer font-semibold'),
          h.ul
            .class('mt-2 space-y-1')
            .children(
              cancelled.map((p) =>
                h.li
                  .class('flex justify-between')
                  .children(
                    h.span(p.name).class('line-through'),
                    h.span('Pase cancelado')
                  )
              )
            )
        )
  );
};

const PassCard = (h: H, auth: Authorization) => {
  const p = auth.passes[0];
  if (p === undefined) return null;
  return CardShell(
    h,
    'Pase',
    null,
    h.div.class('flex items-center justify-between gap-3').children(
      h.div.children(
        h.p(p.code).class('font-semibold tracking-wider'),
        h
          .p('El enlace no cambia aunque edites.')
          .class('text-xs text-[#76777d]')
      ),
      h.button
        .attrs({ type: 'button' })
        .class(ui.pillAction)
        .on('click', Msg.OpenedPass({ passId: p.id }))
        .children('Ver y compartir')
    )
  );
};

const stateChip = (h: H, auth: Authorization, today: string) => {
  const state = stateOf(auth, today);
  if (state === 'cancelada') return StatusChip(h, 'red', 'Cancelada');
  if (state === 'vencida') return StatusChip(h, 'gray', 'Vencida');
  if (state === 'programada') return StatusChip(h, 'blue', 'Programada');
  return StatusChip(h, 'green', 'Vigente');
};

const Detail = (h: H, model: EditPrototypeModel, auth: Authorization) => {
  const today = model.today;
  const closed = closedReason(auth, today);
  const draft = model.draft?.authId === auth.id ? model.draft : null;
  return h.div
    .class('fixed inset-0 z-[45] overflow-y-auto bg-[#f8f9ff]')
    .children(
      h.div.class('mx-auto min-h-dvh max-w-md pb-24').children(
        h.header
          .class(
            'sticky top-0 z-10 flex items-center gap-2 border-b border-[#c6c6cd] bg-[#f8f9ff]/95 px-3 py-3 backdrop-blur'
          )
          .children(
            h.button
              .attrs({ type: 'button' })
              .class(
                'flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-[#0051d5] hover:bg-[#eff4ff]'
              )
              .on('click', Msg.ClosedDetail())
              .children(Icon(h, icons.ArrowLeft, { class: tw`size-4` }), 'Hoy'),
            h
              .p('Autorización')
              .class('flex-1 text-center text-sm font-semibold'),
            h.span.class('w-16')
          ),
        h.div.class('space-y-4 px-4 pt-4').children(
          h.section
            .class(cn(ui.card, 'space-y-3 p-5'))
            .children(
              h.div
                .class('flex items-start gap-3')
                .children(
                  h.span
                    .class(
                      'grid size-12 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700'
                    )
                    .children(
                      Icon(h, TYPE_ICONS[auth.type], { class: tw`size-6` })
                    ),
                  h.div
                    .class('min-w-0 flex-1')
                    .children(
                      h.h2(titleOf(auth)).class('text-xl font-semibold'),
                      h
                        .p(
                          `${TYPE_LABELS[auth.type]} · ${validityOf(auth, today)}`
                        )
                        .class('text-sm text-[#45464d]')
                    ),
                  stateChip(h, auth, today)
                ),
              h
                .p(`Apartamento ${APARTMENT} · creada por ${auth.createdBy}`)
                .class('text-xs text-[#76777d]'),
              LockNote(h, TYPE_LOCK)
            ),
          closed !== null && Banner(h, 'error', closed),
          WhenCard(h, auth, draft, today, closed),
          auth.type === 'evento'
            ? GuestsCard(h, auth, draft, today, closed)
            : [VisitorCard(h, auth, draft, today, closed), PassCard(h, auth)],
          closed === null &&
            h.section
              .class(
                'space-y-3 rounded-2xl border border-[#ffdad6] bg-white p-5'
              )
              .children(
                h.h3('Cancelar').class(cn(ui.overline, 'text-[#ba1a1a]')),
                h.ul
                  .class('space-y-1 text-xs text-[#45464d]')
                  .children(cancelConsequences(auth).map((line) => h.li(line))),
                h.button
                  .attrs({ type: 'button' })
                  .class(cn(ui.dangerButton, 'w-full'))
                  .on('click', Msg.AskedCancel({ id: auth.id }))
                  .children('Cancelar autorización')
              )
        )
      )
    );
};

export const VariantB = (h: H, model: EditPrototypeModel) => {
  const auth = model.auths.find((a) => a.id === model.detailId);
  return auth === undefined ? null : Detail(h, model, auth);
};
