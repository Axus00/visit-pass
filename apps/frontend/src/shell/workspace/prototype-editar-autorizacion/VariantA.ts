/**
 * PROTOTYPE (throwaway). Variant A — «Misma hoja, campos bloqueados»: the
 * «⋯» sheet of #14 keeps its three buttons, and «Editar fechas o datos» opens
 * the same «Autorizar Visita» sheet filled in. What can't change stays in
 * place, disabled, with a lock and its reason underneath. In an Evento the
 * guest list is edited in the same form: rename, ✕ to mark for removal
 * (undo until saving) and «+ Invitado». One «Guardar cambios» applies it all.
 */
import type { Html } from 'effect/ui/html';

import { Icon, cn, icons, tw } from '@repo/ui';

import { type EditPrototypeModel, Msg } from './EditPrototypeMessage.ts';
import {
  type Authorization,
  type Draft,
  FAVORITES,
  TYPE_LABELS,
  TYPE_LOCK,
  type VisitType,
  closedReason,
  dateError,
  formatTime,
  hasEntered,
  livePasses,
  removeLockReason,
  startLockReason,
  titleOf,
  validityOf,
  visitorLockReason,
} from './editPrototypeData.ts';
import {
  Banner,
  DateField,
  FieldLabel,
  LockNote,
  NewGuestRows,
  PassChip,
  Sheet,
  TextField,
  WeekdayPicker,
  dateLimits,
  ui,
} from './editPrototypeParts.ts';

type H = Html.H<Msg>;

const TypeSegments = (h: H, current: VisitType) =>
  h.div.class('space-y-1.5').children(
    h.div.class('flex rounded-lg border border-[#c6c6cd] p-1').children(
      (['temporal', 'evento', 'servicio'] as const).map((option) =>
        h.span
          .attr('aria-disabled', option === current ? undefined : 'true')
          .class(
            cn(
              'flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold tracking-wide',
              option === current ? 'bg-[#0051d5] text-white' : 'text-[#c6c6cd]'
            )
          )
          .children(
            option !== current && Icon(h, icons.Lock, { class: tw`size-3` }),
            TYPE_LABELS[option]
          )
      )
    ),
    LockNote(h, TYPE_LOCK)
  );

const GuestList = (
  h: H,
  auth: Authorization,
  draft: Draft,
  today: string,
  inlineRemove: boolean
) => {
  const live = livePasses(auth);
  const taken = live.map((p) => p.name);
  const marked = draft.removed.length;
  return h.div.class('space-y-2').children(
    h.div
      .class('flex items-baseline justify-between')
      .children(
        FieldLabel(h, `Invitados (${live.length - marked})`),
        h.span('Un Pase por invitado').class('text-xs text-[#76777d]')
      ),
    draft.guests.map((guest, index) => {
      const p = auth.passes.find((x) => x.id === guest.passId);
      if (p === undefined) return null;
      const isRemoved = draft.removed.includes(p.id);
      const visitorLock = visitorLockReason(p, today);
      const removeLock = removeLockReason(auth, p);
      return h.div
        .class(
          cn(
            'space-y-1.5 rounded-lg border p-2',
            isRemoved
              ? 'border-dashed border-[#ffdad6] bg-[#fff8f7]'
              : 'border-[#e5e8f0]'
          )
        )
        .children(
          h.div.class('flex items-center gap-2').children(
            isRemoved
              ? h.p
                  .class(
                    'min-w-0 flex-1 truncate px-1 text-sm text-[#93000a] line-through'
                  )
                  .children(p.name)
              : h.input
                  .attrs({ type: 'text', 'aria-label': `Nombre de ${p.name}` })
                  .disabled(visitorLock !== null)
                  .class(cn(ui.input, 'h-10 min-w-0 flex-[3] px-3 text-sm'))
                  .value(visitorLock === null ? guest.name : p.name)
                  .on('input', ({ value }) =>
                    Msg.ChangedGuest({ index, field: 'name', value })
                  ),
            !isRemoved &&
              h.input
                .attrs({
                  type: 'text',
                  placeholder: 'Doc. (opc.)',
                  inputmode: 'numeric',
                  'aria-label': `Documento de ${p.name}`,
                })
                .disabled(visitorLock !== null)
                .class(cn(ui.input, 'h-10 min-w-0 flex-[2] px-3 text-sm'))
                .value(visitorLock === null ? guest.document : p.document)
                .on('input', ({ value }) =>
                  Msg.ChangedGuest({ index, field: 'document', value })
                ),
            isRemoved
              ? h.button
                  .attrs({ type: 'button' })
                  .class(
                    'flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0051d5]'
                  )
                  .on('click', Msg.ToggledRemoved({ passId: p.id }))
                  .children(
                    Icon(h, icons.Undo2, { class: tw`size-3.5` }),
                    'Deshacer'
                  )
              : !inlineRemove
                ? null
                : removeLock === null
                  ? h.button
                      .attrs({
                        type: 'button',
                        'aria-label': `Quitar a ${p.name}`,
                      })
                      .class(
                        'grid size-8 shrink-0 place-items-center rounded-full text-[#76777d] hover:bg-[#ffdad6] hover:text-[#ba1a1a]'
                      )
                      .on('click', Msg.ToggledRemoved({ passId: p.id }))
                      .children(Icon(h, icons.X, { class: tw`size-4` }))
                  : h.span
                      .attrs({ title: removeLock })
                      .class(
                        'grid size-8 shrink-0 place-items-center text-[#c6c6cd]'
                      )
                      .children(Icon(h, icons.Lock, { class: tw`size-4` }))
          ),
          h.div
            .class('flex items-center justify-between gap-2 px-1')
            .children(
              h.span
                .class('truncate text-[11px] text-[#76777d]')
                .children(
                  isRemoved
                    ? p.sent
                      ? 'Al guardar, su Pase se cancela y el enlace que ya tiene mostrará «Pase cancelado».'
                      : 'Al guardar, su Pase se cancela.'
                    : hasEntered(p)
                      ? `${p.code} · entró ${formatTime(p.entryAt ?? '')}`
                      : p.code
                ),
              !isRemoved && PassChip(h, p)
            ),
          !isRemoved && visitorLock !== null && LockNote(h, visitorLock, 'px-1')
        );
    }),
    NewGuestRows(h, draft.guests, taken, FAVORITES),
    !inlineRemove &&
      h.button
        .attrs({ type: 'button' })
        .class(
          'flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#ba1a1a]'
        )
        .on('click', Msg.StartedEdit({ id: auth.id, part: 'remove' }))
        .children(
          Icon(h, icons.UserX, { class: tw`size-3.5` }),
          'Quitar invitados'
        )
  );
};

const summaryOf = (auth: Authorization, draft: Draft) => {
  const added = draft.guests.filter(
    (g) => g.passId === null && g.name.trim() !== ''
  ).length;
  const moved =
    draft.startDate !== auth.startDate ||
    draft.endDate !== auth.endDate ||
    draft.weekdays.join() !== auth.weekdays.join();
  return [
    draft.removed.length > 0 &&
      `se cancela${draft.removed.length > 1 ? `n ${draft.removed.length} Pases` : ' 1 Pase'}`,
    added > 0 &&
      `${added} invitado${added > 1 ? 's' : ''} nuevo${added > 1 ? 's' : ''} con su Pase para enviar`,
    moved && 'quienes ya tienen el Pase verán la nueva fecha',
  ].filter((x): x is string => typeof x === 'string');
};

export const EditSheet = (
  h: H,
  model: EditPrototypeModel,
  draft: Draft,
  inlineRemove = true
) => {
  const auth = model.auths.find((a) => a.id === draft.authId);
  if (auth === undefined) return null;
  const today = model.today;
  const closed = closedReason(auth, today);
  const lockAll = closed ?? null;
  const first = auth.passes[0];
  const visitorLock =
    lockAll ?? (first === undefined ? null : visitorLockReason(first, today));
  const startLock = lockAll ?? startLockReason(auth, today);
  const limits = dateLimits(auth, today);
  const liveError = closed === null ? dateError(auth, draft, today) : null;
  const summary = summaryOf(auth, draft);

  const fields = (() => {
    if (auth.type === 'evento')
      return [
        TextField(h, {
          label: 'Nombre del evento (opcional)',
          field: 'eventName',
          value: draft.eventName,
          placeholder: 'Ej. Cumpleaños de Sofi',
          lock: lockAll,
        }),
        DateField(h, {
          label: 'Fecha',
          field: 'startDate',
          value: draft.startDate,
          min: limits.startMin,
          max: limits.startMax,
          lock: startLock,
        }),
        closed === null && GuestList(h, auth, draft, today, inlineRemove),
      ];
    const name = TextField(h, {
      label: 'Nombre del Invitado',
      field: 'name',
      value: visitorLock === null ? draft.name : (first?.name ?? ''),
      lock: visitorLock,
    });
    const document = TextField(h, {
      label: 'Documento (Opcional)',
      field: 'document',
      value: visitorLock === null ? draft.document : (first?.document ?? ''),
      placeholder: 'Cédula',
      numeric: true,
      lock: visitorLock === null ? null : '',
    });
    if (auth.type === 'servicio')
      return [
        name,
        h.div.class('grid grid-cols-2 gap-4').children(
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
            lock: lockAll === null ? null : '',
          })
        ),
        startLock !== null && lockAll === null && LockNote(h, startLock),
        lockAll === null && WeekdayPicker(h, draft.weekdays),
        document,
      ];
    return [
      name,
      h.div.class('grid grid-cols-2 gap-4').children(
        DateField(h, {
          label: 'Fecha',
          field: 'startDate',
          value: draft.startDate,
          min: limits.startMin,
          max: limits.startMax,
          lock: startLock === null ? null : '',
        }),
        document
      ),
      startLock !== null && lockAll === null && LockNote(h, startLock),
    ];
  })();

  return Sheet(
    h,
    {
      title: 'Editar Autorización',
      subtitle: `${titleOf(auth)} · Apartamento Torre 2 · 1104`,
      onClose: Msg.CancelledEdit(),
      z: 'z-[52]',
    },
    closed !== null && Banner(h, 'error', closed),
    TypeSegments(h, auth.type),
    ...fields,
    (draft.error ?? liveError) !== null &&
      Banner(h, 'error', draft.error ?? liveError ?? ''),
    closed === null &&
      summary.length > 0 &&
      Banner(
        h,
        'info',
        `Al guardar: ${summary.join(' · ')}. El enlace del Pase no cambia.`
      ),
    h.button
      .attrs({ type: 'button' })
      .disabled(closed !== null)
      .class(ui.primaryButton)
      .on('click', Msg.SavedEdit())
      .children('Guardar cambios'),
    closed === null &&
      h.button
        .attrs({ type: 'button' })
        .class('mx-auto block text-sm font-medium text-[#ba1a1a]')
        .on('click', Msg.AskedCancel({ id: auth.id }))
        .children('Cancelar autorización')
  );
};

const ManageSheet = (h: H, model: EditPrototypeModel, auth: Authorization) =>
  Sheet(
    h,
    { title: titleOf(auth), onClose: Msg.ClosedManage() },
    h.p
      .class('text-sm text-[#45464d]')
      .children(
        `${TYPE_LABELS[auth.type]} · ${validityOf(auth, model.today)} · creada por ${auth.createdBy}`
      ),
    h.button
      .attrs({ type: 'button' })
      .class(cn(ui.actionButton, 'w-full'))
      .on('click', Msg.OpenedPass({ passId: livePasses(auth)[0]?.id ?? '' }))
      .children('Ver y compartir Pase'),
    h.button
      .attrs({ type: 'button' })
      .class(cn(ui.ghostButton, 'w-full'))
      .on('click', Msg.StartedEdit({ id: auth.id, part: 'all' }))
      .children(
        Icon(h, icons.Pencil, { class: tw`size-4` }),
        auth.type === 'evento'
          ? 'Editar fecha o invitados'
          : 'Editar fechas o datos'
      ),
    h.button
      .attrs({ type: 'button' })
      .class(cn(ui.dangerButton, 'w-full'))
      .on('click', Msg.AskedCancel({ id: auth.id }))
      .children('Cancelar autorización')
  );

export const VariantA = (h: H, model: EditPrototypeModel) => {
  const auth = model.auths.find((a) => a.id === model.manageId);
  return [
    auth !== undefined && model.draft === null && ManageSheet(h, model, auth),
    model.draft !== null && EditSheet(h, model, model.draft),
  ];
};
