/**
 * PROTOTYPE (throwaway). Variant C — «Acciones guiadas»: «⋯» lists what can
 * be done, each action with its current value. An action that the rules
 * forbid stays visible, greyed, with its reason. Choosing one opens a small
 * sheet that asks a single thing (which day, which name, who to add, who to
 * remove) and names its button after the result («Mover a dom 13 dic»).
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
  addDays,
  closedReason,
  dateError,
  describeWeekdays,
  formatDay,
  formatLongDay,
  hasEntered,
  livePasses,
  removeLockReason,
  startLockReason,
  titleOf,
  validityOf,
  visitorLockReason,
  weekdayOf,
} from './editPrototypeData.ts';
import {
  Avatar,
  Banner,
  DateField,
  LockNote,
  NewGuestRows,
  PassChip,
  Sheet,
  TextField,
  WeekdayPicker,
  dateLimits,
  passLine,
  ui,
} from './editPrototypeParts.ts';

type H = Html.H<Msg>;

const ActionRow = (
  h: H,
  options: {
    readonly icon: Icon;
    readonly label: string;
    readonly value: string;
    readonly onClick: Msg;
    readonly lock?: string | null;
    readonly danger?: boolean;
  }
) => {
  const lock = options.lock ?? null;
  if (lock !== null)
    return h.div
      .attr('aria-disabled', 'true')
      .class('flex items-start gap-3 px-4 py-3')
      .children(
        h.span
          .class(
            'grid size-10 shrink-0 place-items-center rounded-full bg-[#eef0f6] text-[#c6c6cd]'
          )
          .children(Icon(h, options.icon, { class: tw`size-5` })),
        h.div
          .class('min-w-0 flex-1 space-y-1')
          .children(
            h.p(options.label).class('text-sm font-medium text-[#76777d]'),
            LockNote(h, lock)
          )
      );
  return h.button
    .attrs({ type: 'button' })
    .class(
      'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#f8f9ff]'
    )
    .on('click', options.onClick)
    .children(
      h.span
        .class(
          cn(
            'grid size-10 shrink-0 place-items-center rounded-full',
            options.danger === true
              ? 'bg-[#ffdad6] text-[#ba1a1a]'
              : 'bg-[#dce9ff] text-[#0051d5]'
          )
        )
        .children(Icon(h, options.icon, { class: tw`size-5` })),
      h.span
        .class('min-w-0 flex-1')
        .children(
          h
            .span(options.label)
            .class(
              cn(
                'block text-sm font-medium',
                options.danger === true && 'text-[#ba1a1a]'
              )
            ),
          options.value !== '' &&
            h.span(options.value).class('block truncate text-xs text-[#76777d]')
        ),
      Icon(h, icons.ChevronRight, { class: tw`size-4 shrink-0 text-[#76777d]` })
    );
};

/**
 * The «⋯» action list. `editPart` maps each action to the draft part it
 * opens, so variant D can send the edits to A's form.
 */
export const ActionsSheet = (
  h: H,
  model: EditPrototypeModel,
  auth: Authorization,
  editPart: (part: 'dates' | 'visitor' | 'add') => string = (part) => part
) => {
  const today = model.today;
  const closed = closedReason(auth, today);
  const id = auth.id;
  const live = livePasses(auth);
  const first = auth.passes[0];
  const removable = live.filter((p) => removeLockReason(auth, p) === null);
  const visitorLock =
    first === undefined ? null : visitorLockReason(first, today);
  const actions = (() => {
    if (closed !== null) return [];
    if (auth.type === 'evento')
      return [
        ActionRow(h, {
          icon: icons.CalendarDays,
          label: 'Cambiar fecha',
          value: formatLongDay(auth.startDate),
          onClick: Msg.StartedEdit({ id, part: editPart('dates') }),
          lock: startLockReason(auth, today),
        }),
        ActionRow(h, {
          icon: icons.UserPlus,
          label: 'Agregar invitados',
          value: `${live.length} invitados · un Pase nuevo por cada uno`,
          onClick: Msg.StartedEdit({ id, part: editPart('add') }),
        }),
        ActionRow(h, {
          icon: icons.UserX,
          label: 'Quitar invitados',
          value: `${removable.length} se pueden quitar`,
          onClick: Msg.StartedEdit({ id, part: 'remove' }),
          lock:
            removable.length === 0
              ? 'Nadie se puede quitar: ya entraron o es el último invitado.'
              : null,
        }),
      ];
    return [
      ActionRow(h, {
        icon: icons.CalendarDays,
        label:
          auth.type === 'servicio'
            ? 'Cambiar vigencia y días'
            : 'Cambiar fecha',
        value: validityOf(auth, today),
        onClick: Msg.StartedEdit({ id, part: editPart('dates') }),
        lock: auth.type === 'servicio' ? null : startLockReason(auth, today),
      }),
      ActionRow(h, {
        icon: icons.Pencil,
        label: 'Corregir nombre o documento',
        value: `${first?.name ?? ''}${first?.document ? ` · ${first.document}` : ' · sin documento'}`,
        onClick: Msg.StartedEdit({ id, part: editPart('visitor') }),
        lock: visitorLock,
      }),
    ];
  })();
  return Sheet(
    h,
    {
      title: titleOf(auth),
      subtitle: `${TYPE_LABELS[auth.type]} · ${validityOf(auth, today)} · creada por ${auth.createdBy}`,
      onClose: Msg.ClosedManage(),
    },
    closed !== null && Banner(h, 'error', closed),
    h.div
      .class(cn(ui.card, '-mx-2 divide-y divide-[#e5e8f0] overflow-hidden'))
      .children(
        ActionRow(h, {
          icon: icons.Send,
          label:
            auth.type === 'evento'
              ? 'Ver y enviar Pases'
              : 'Ver y compartir Pase',
          value:
            auth.type === 'evento'
              ? `${live.filter((p) => p.sent).length} de ${live.length} enviados`
              : (first?.code ?? ''),
          onClick: Msg.OpenedPass({ passId: live[0]?.id ?? '' }),
        }),
        actions,
        closed === null &&
          ActionRow(h, {
            icon: icons.OctagonX,
            label: 'Cancelar autorización',
            value:
              auth.type === 'evento'
                ? `Cancela los ${live.filter((p) => !hasEntered(p)).length} Pases sin usar`
                : '',
            onClick: Msg.AskedCancel({ id }),
            danger: true,
          })
      ),
    LockNote(h, TYPE_LOCK)
  );
};

const nextSaturday = (today: string) => {
  const delta = (6 - weekdayOf(today) + 7) % 7 || 7;
  return addDays(today, delta);
};

const DateStep = (h: H, auth: Authorization, draft: Draft, today: string) => {
  const limits = dateLimits(auth, today);
  const live = dateError(auth, draft, today);
  if (auth.type === 'servicio') {
    const startLock = startLockReason(auth, today);
    return [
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
      (draft.error ?? live) !== null &&
        Banner(h, 'error', draft.error ?? live ?? ''),
      h.button
        .attrs({ type: 'button' })
        .class(cn(ui.actionButton, 'w-full'))
        .on('click', Msg.SavedEdit())
        .children(
          `Guardar: ${describeWeekdays(draft.weekdays) || 'sin días'} hasta ${formatDay(draft.endDate, today)}`
        ),
    ];
  }
  const chips = [today, addDays(today, 1), nextSaturday(today)].filter(
    (d, i, all) => all.indexOf(d) === i
  );
  const isSame = draft.startDate === auth.startDate;
  return [
    h.p('¿Para qué día?').class('text-base font-semibold'),
    h.div.class('flex flex-wrap gap-2').children(
      chips.map((day) =>
        h.button
          .attrs({
            type: 'button',
            'aria-pressed': draft.startDate === day ? 'true' : 'false',
          })
          .class(
            cn(
              'rounded-full border px-4 py-2 text-sm font-medium',
              draft.startDate === day
                ? 'border-[#0051d5] bg-[#0051d5] text-white'
                : 'border-[#c6c6cd] bg-white'
            )
          )
          .on('click', Msg.ChangedField({ field: 'startDate', value: day }))
          .children(
            `${formatDay(day, today)}${day === auth.startDate ? ' (actual)' : ''}`
          )
      )
    ),
    DateField(h, {
      label: 'Otra fecha',
      field: 'startDate',
      value: draft.startDate,
      min: limits.startMin,
      max: limits.startMax,
    }),
    Banner(
      h,
      'info',
      auth.type === 'evento'
        ? `Los ${livePasses(auth).length} Pases se mueven juntos. Los enlaces no cambian; después te ofrecemos avisar a quienes ya lo tienen.`
        : 'El enlace no cambia: el Pase mostrará el nuevo día. Después te ofrecemos avisarle.'
    ),
    (draft.error ?? live) !== null &&
      Banner(h, 'error', draft.error ?? live ?? ''),
    h.button
      .attrs({ type: 'button' })
      .disabled(isSame)
      .class(cn(ui.actionButton, 'w-full'))
      .on('click', Msg.SavedEdit())
      .children(
        isSame ? 'Elige otro día' : `Mover a ${formatLongDay(draft.startDate)}`
      ),
  ];
};

const VisitorStep = (
  h: H,
  auth: Authorization,
  draft: Draft,
  today: string
) => {
  const p = auth.passes[0];
  const lock = p === undefined ? null : visitorLockReason(p, today);
  return [
    TextField(h, {
      label: 'Nombre',
      field: 'name',
      value: lock === null ? draft.name : (p?.name ?? ''),
      lock,
    }),
    TextField(h, {
      label: 'Documento (Opcional)',
      field: 'document',
      value: lock === null ? draft.document : (p?.document ?? ''),
      placeholder: 'Cédula',
      numeric: true,
      lock: lock === null ? null : '',
    }),
    h.p
      .class('text-xs text-[#45464d]')
      .children(
        'Para corregir errores de escritura. Si viene otra persona, cancela y autoriza a la nueva.'
      ),
    draft.error !== null && Banner(h, 'error', draft.error),
    h.button
      .attrs({ type: 'button' })
      .disabled(lock !== null)
      .class(cn(ui.actionButton, 'w-full'))
      .on('click', Msg.SavedEdit())
      .children('Guardar datos'),
  ];
};

const AddStep = (h: H, auth: Authorization, draft: Draft) => {
  const count = draft.guests.filter((g) => g.name.trim() !== '').length;
  return [
    h.p('¿A quién más invitas?').class('text-base font-semibold'),
    NewGuestRows(
      h,
      draft.guests,
      livePasses(auth).map((p) => p.name),
      FAVORITES
    ),
    h.p
      .class('text-xs text-[#45464d]')
      .children(
        'Cada uno recibe su propio Pase. A los demás invitados no les llega nada.'
      ),
    draft.error !== null && Banner(h, 'error', draft.error),
    h.button
      .attrs({ type: 'button' })
      .disabled(count === 0)
      .class(cn(ui.actionButton, 'w-full'))
      .on('click', Msg.SavedEdit())
      .children(
        count === 0 ? 'Agregar' : `Agregar ${count} y enviar sus Pases`
      ),
  ];
};

const RemoveStep = (h: H, auth: Authorization, draft: Draft) => {
  const count = draft.removed.length;
  const sent = auth.passes.filter(
    (p) => draft.removed.includes(p.id) && p.sent
  ).length;
  return [
    h.p('¿A quién quitas de la lista?').class('text-base font-semibold'),
    h.ul
      .class(cn(ui.card, 'divide-y divide-[#e5e8f0] overflow-hidden'))
      .children(
        livePasses(auth).map((p) => {
          const lock = removeLockReason(auth, p);
          const isOn = draft.removed.includes(p.id);
          const lastLeft = lock !== null && !hasEntered(p);
          const blocked = hasEntered(p) || (lastLeft && !isOn);
          return h.li.children(
            h.button
              .attrs({
                type: 'button',
                'aria-pressed': isOn ? 'true' : 'false',
              })
              .disabled(blocked)
              .class(
                cn(
                  'flex w-full items-center gap-3 px-4 py-3 text-left disabled:cursor-not-allowed disabled:opacity-60',
                  isOn && 'bg-[#fff8f7]'
                )
              )
              .on('click', Msg.ToggledRemoved({ passId: p.id }))
              .children(
                h.span
                  .class(
                    cn(
                      'grid size-5 shrink-0 place-items-center rounded border',
                      isOn
                        ? 'border-[#ba1a1a] bg-[#ba1a1a] text-white'
                        : 'border-[#c6c6cd] bg-white'
                    )
                  )
                  .children(
                    isOn && Icon(h, icons.Check, { class: tw`size-3.5` })
                  ),
                Avatar(h, p.name, 'size-8 text-[10px]'),
                h.span
                  .class('min-w-0 flex-1')
                  .children(
                    h
                      .span(p.name)
                      .class(
                        cn(
                          'block truncate text-sm font-medium',
                          isOn && 'line-through'
                        )
                      ),
                    h
                      .span(hasEntered(p) ? (lock ?? '') : passLine(p))
                      .class('block truncate text-xs text-[#76777d]')
                  ),
                PassChip(h, p)
              )
          );
        })
      ),
    count > 0 &&
      Banner(
        h,
        'warning',
        `${count === 1 ? 'Su Pase queda cancelado' : `Sus ${count} Pases quedan cancelados`} y el Portero lo${count > 1 ? 's' : ''} rechazará.${sent > 0 ? ` ${sent === 1 ? 'Ya tenía el enlace: mostrará' : 'Los que ya tenían el enlace verán'} «Pase cancelado».` : ''}`
      ),
    draft.error !== null && Banner(h, 'error', draft.error),
    h.button
      .attrs({ type: 'button' })
      .disabled(count === 0)
      .class(
        'flex h-12 w-full items-center justify-center rounded-lg bg-[#ba1a1a] text-sm font-medium text-white disabled:opacity-40'
      )
      .on('click', Msg.SavedEdit())
      .children(count === 0 ? 'Quitar' : `Quitar ${count}`),
  ];
};

const STEP_TITLES: Record<string, string> = {
  dates: 'Cambiar fecha',
  visitor: 'Corregir datos',
  add: 'Agregar invitados',
  remove: 'Quitar invitados',
};

export const StepSheet = (h: H, model: EditPrototypeModel, draft: Draft) => {
  const auth = model.auths.find((a) => a.id === draft.authId);
  if (auth === undefined) return null;
  const today = model.today;
  const closed = closedReason(auth, today);
  const body = (() => {
    if (closed !== null) return [Banner(h, 'error', closed)];
    if (draft.part === 'visitor') return VisitorStep(h, auth, draft, today);
    if (draft.part === 'add') return AddStep(h, auth, draft);
    if (draft.part === 'remove') return RemoveStep(h, auth, draft);
    return DateStep(h, auth, draft, today);
  })();
  return Sheet(
    h,
    {
      title:
        draft.part === 'dates' && auth.type === 'servicio'
          ? 'Cambiar vigencia y días'
          : (STEP_TITLES[draft.part] ?? 'Editar'),
      subtitle: titleOf(auth),
      onClose: Msg.CancelledEdit(),
      z: 'z-[52]',
    },
    ...body
  );
};

export const VariantC = (h: H, model: EditPrototypeModel) => {
  const auth = model.auths.find((a) => a.id === model.manageId);
  return [
    auth !== undefined && model.draft === null && ActionsSheet(h, model, auth),
    model.draft !== null && StepSheet(h, model, model.draft),
  ];
};
