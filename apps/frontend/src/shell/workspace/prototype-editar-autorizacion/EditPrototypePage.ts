/**
 * PROTOTYPE (throwaway, branch `prototype/editar-autorizacion`).
 *
 * Question (#49): how does a Residente edit an Autorización already created,
 * and the guests of an Evento? Rules from #8: dates, weekdays and the
 * Visitante's data while it's neither vencida nor cancelada; the Visitante's
 * data only before the first Ingreso; Tipo and Apartamento never; the Pase
 * link doesn't change.
 *
 * Three variants on `/sandbox/prototype-editar-autorizacion?variant=A|B|C`,
 * hosted in a copy of the Residente's «Agenda de hoy» (#14, variant C) with
 * in-memory data and a frozen clock (sáb 12 dic 2026, 15:40). The «Simular»
 * bar plays the Portero (an Ingreso while editing) and midnight (the
 * Autorización expires while editing).
 */
import { AppNavigation } from '#routes';
import { Effect, Schema } from 'effect';
import { Command, Component, Router, type View } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';

import { Icon, cn, icons, tw } from '@repo/ui';

import { PrototypeSwitcher } from '#common/components/PrototypeSwitcher';

import {
  EditPrototypeModel,
  Msg,
  type SendList,
  VARIANTS,
} from './EditPrototypeMessage.ts';
import { VariantA } from './VariantA.ts';
import { VariantB } from './VariantB.ts';
import { VariantC } from './VariantC.ts';
import { VariantD } from './VariantD.ts';
import {
  APARTMENT,
  type Authorization,
  type Draft,
  FAVORITES,
  type Pass,
  TODAY,
  TYPE_LABELS,
  UNIT_NAME,
  addDays,
  cancelConsequences,
  closedReason,
  dateError,
  draftOf,
  firstName,
  formatDay,
  formatLongDay,
  formatTime,
  hasEntered,
  initialAuthorizations,
  isInside,
  livePasses,
  startLockReason,
  stateOf,
  titleOf,
  validityOf,
  visitorLockReason,
  weekdayOf,
} from './editPrototypeData.ts';
import {
  Avatar,
  FakeQr,
  PassChip,
  Sheet,
  StatusChip,
  TYPE_ICONS,
  ui,
} from './editPrototypeParts.ts';

type H = Html.H<Msg>;
type Model = EditPrototypeModel;

const ClearToast = Command.make(
  'prototype-editar/ClearToast',
  { args: { toastId: Schema.Finite } },
  ({ toastId }) =>
    Effect.sleep(4500).pipe(Effect.as(Msg.ClearedToast({ toastId })))
);

const init = (): Model => ({
  today: TODAY,
  auths: initialAuthorizations,
  tab: 'hoy',
  manageId: null,
  detailId: null,
  draft: null,
  confirm: null,
  passId: null,
  sendList: null,
  toast: null,
  toastId: 0,
  seq: 0,
});

const findAuth = (model: Model, id: string | null) =>
  model.auths.find((a) => a.id === id);

const authOfPass = (model: Model, passId: string | null) =>
  model.auths.find((a) => a.passes.some((p) => p.id === passId));

const newCode = (n: number) => {
  const digits = String((n * 482_913 + 271_828) % 1_000_000).padStart(6, '0');
  return `VP-${digits.slice(0, 3)} ${digits.slice(3)}`;
};

/** Applies the draft: what the rules let through, plus notes for what they stopped. */
const saveDraft = (model: Model, draft: Draft) => {
  const auth = findAuth(model, draft.authId);
  if (auth === undefined) return { error: 'No existe.' } as const;
  const closed = closedReason(auth, model.today);
  if (closed !== null) return { error: closed } as const;

  const part = draft.part;
  const editsDates = ['all', 'dates'].includes(part);
  const editsVisitor =
    ['all', 'visitor'].includes(part) && auth.type !== 'evento';
  const editsGuests = ['all', 'add', 'remove'].includes(part);
  const guestId = part.startsWith('guest:') ? part.slice(6) : null;

  const newGuests = draft.guests
    .filter((g) => g.passId === null)
    .map((g) => ({ name: g.name.trim(), document: g.document.trim() }))
    .filter((g) => g.name !== '');
  if (part === 'add' && newGuests.length === 0)
    return { error: 'Escribe el nombre del invitado.' } as const;
  if (part === 'remove' && draft.removed.length === 0)
    return { error: 'Elige a quién quitar.' } as const;
  const edited = new Map(
    draft.guests.flatMap((g) =>
      g.passId === null ? [] : [[g.passId, g] as const]
    )
  );
  if ([...edited.values()].some((g) => g.name.trim() === ''))
    return { error: 'Escribe el nombre de cada invitado.' } as const;
  const hasName = editsVisitor || guestId !== null;
  if (hasName && draft.name.trim() === '')
    return { error: 'Escribe el nombre del Visitante.' } as const;
  const remaining =
    livePasses(auth).length - draft.removed.length + newGuests.length;
  if (auth.type === 'evento' && editsGuests && remaining === 0)
    return {
      error: 'El Evento se queda sin invitados. Para eso, cancélalo.',
    } as const;
  const datesError = editsDates ? dateError(auth, draft, model.today) : null;
  if (datesError !== null) return { error: datesError } as const;

  const notes: Array<string> = [];
  const startLock = startLockReason(auth, model.today);
  const startMoved = editsDates && draft.startDate !== auth.startDate;
  const keepStart = startMoved && startLock !== null;
  if (keepStart) notes.push(`La fecha no se movió: ${startLock}`);
  const startDate = editsDates && !keepStart ? draft.startDate : auth.startDate;
  const endDate =
    auth.type === 'servicio'
      ? editsDates
        ? draft.endDate
        : auth.endDate
      : startDate;
  const weekdays =
    editsDates && auth.type === 'servicio' ? draft.weekdays : auth.weekdays;

  const datesChanged =
    startDate !== auth.startDate ||
    endDate !== auth.endDate ||
    weekdays.join() !== auth.weekdays.join();

  const editedPassId =
    guestId ?? (editsVisitor ? (auth.passes[0]?.id ?? null) : null);
  const passes = auth.passes.map((p): Pass => {
    if (p.id === editedPassId) {
      const changed =
        draft.name.trim() !== p.name || draft.document.trim() !== p.document;
      const lock = visitorLockReason(p, model.today);
      if (changed && lock !== null) {
        notes.push(
          `${firstName(p.name)} ingresó a las ${formatTime(p.entryAt ?? '')} mientras editabas: sus datos no se cambiaron.`
        );
        return p;
      }
      return { ...p, name: draft.name.trim(), document: draft.document.trim() };
    }
    const guestEdit = edited.get(p.id);
    const guestChanged =
      guestEdit !== undefined &&
      (guestEdit.name.trim() !== p.name ||
        guestEdit.document.trim() !== p.document);
    if (guestChanged && !draft.removed.includes(p.id)) {
      if (hasEntered(p)) {
        notes.push(
          `${firstName(p.name)} ingresó a las ${formatTime(p.entryAt ?? '')} mientras editabas: sus datos no se cambiaron.`
        );
        return p;
      }
      return {
        ...p,
        name: guestEdit.name.trim(),
        document: guestEdit.document.trim(),
      };
    }
    if (editsGuests && draft.removed.includes(p.id)) {
      if (hasEntered(p)) {
        notes.push(`${firstName(p.name)} ya ingresó: no se quitó.`);
        return p;
      }
      return { ...p, cancelled: true };
    }
    return p;
  });
  const added = (editsGuests ? newGuests : []).map((g, i): Pass => ({
    id: `p-new-${model.seq + i}`,
    name: g.name,
    document: g.document,
    code: newCode(model.seq + i + 1),
    cancelled: false,
    sent: false,
    entryAt: null,
    entryDay: null,
    exitAt: null,
  }));
  const updated: Authorization = {
    ...auth,
    startDate,
    endDate,
    weekdays,
    eventName: editsDates ? draft.eventName.trim() : auth.eventName,
    passes: [...passes, ...added],
  };
  const removedCount = passes.filter(
    (p, i) => p.cancelled && !auth.passes[i]?.cancelled
  ).length;

  const toNotify = updated.passes.filter(
    (p) => !p.cancelled && p.sent && !hasEntered(p)
  );
  const sendList: SendList | null =
    added.length > 0
      ? { authId: auth.id, passIds: added.map((p) => p.id), reason: 'new' }
      : datesChanged && toNotify.length > 0
        ? {
            authId: auth.id,
            passIds: toNotify.map((p) => p.id),
            reason: 'date',
          }
        : null;

  const summary = [
    datesChanged && `Fecha: ${validityOf(updated, model.today)}`,
    added.length > 0 &&
      `${added.length} invitado${added.length > 1 ? 's' : ''} nuevo${added.length > 1 ? 's' : ''}`,
    removedCount > 0 &&
      `${removedCount} Pase${removedCount > 1 ? 's' : ''} cancelado${removedCount > 1 ? 's' : ''}`,
  ].filter((x): x is string => typeof x === 'string');
  const toast = [
    notes.length > 0 ? notes.join(' ') : 'Cambios guardados.',
    ...summary,
    'El enlace del Pase no cambia.',
  ].join(' · ');
  return {
    auths: model.auths.map((a) => (a.id === auth.id ? updated : a)),
    sendList,
    toast,
    seq: model.seq + added.length,
  } as const;
};

const showToast = ($: { model: Model }, text: string) => {
  const toastId = $.model.toastId + 1;
  return { toast: text, toastId, command: ClearToast.make({ toastId }) };
};

/* ---------- the host: Agenda de hoy (#14, C) ---------- */

const AgendaSection = (
  h: H,
  title: string,
  count: number,
  empty: string,
  rows: View.Children<Msg, never>
) =>
  h.section.children(
    h.h2
      .class(cn(ui.overline, 'mb-2 flex items-center gap-2 px-1'))
      .children(
        title,
        h.span
          .class('rounded-full bg-[#dce9ff] px-1.5 text-[11px]')
          .children(String(count))
      ),
    h.div
      .class(cn(ui.card, 'divide-y divide-[#c6c6cd] overflow-hidden'))
      .children(
        count === 0
          ? h.p(empty).class('px-4 py-4 text-sm text-[#76777d]')
          : rows
      )
  );

const MoreButton = (h: H, authId: string, label: string) =>
  h.button
    .attrs({ type: 'button', 'aria-label': `Opciones de ${label}` })
    .class(
      'grid size-9 shrink-0 place-items-center rounded-full text-[#45464d] hover:bg-[#eff4ff]'
    )
    .on('click', Msg.OpenedManage({ id: authId }))
    .children(Icon(h, icons.Ellipsis, { class: tw`size-5` }));

const ExpectedRow = (
  h: H,
  auth: Authorization,
  title: string,
  subtitle: string,
  passId: string
) =>
  h.div.class('flex items-center gap-3 px-4 py-3').children(
    h.button
      .attrs({ type: 'button' })
      .class('flex min-w-0 flex-1 items-center gap-3 text-left')
      .on('click', Msg.OpenedPass({ passId }))
      .children(
        h.span
          .class(
            'grid size-10 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700'
          )
          .children(Icon(h, TYPE_ICONS[auth.type], { class: tw`size-5` })),
        h.span
          .class('min-w-0')
          .children(
            h.span(title).class('block truncate text-sm font-medium'),
            h.span(subtitle).class('block truncate text-xs text-[#76777d]')
          )
      ),
    MoreButton(h, auth.id, title)
  );

const Agenda = (h: H, model: Model) => {
  const today = model.today;
  const inside = model.auths.flatMap((auth) =>
    auth.passes.filter(isInside).map((p) => ({ auth, p }))
  );
  const expected = model.auths
    .filter((a) => stateOf(a, today) === 'vigente')
    .flatMap((auth) =>
      livePasses(auth)
        .filter((p) =>
          auth.type === 'servicio'
            ? auth.weekdays.includes(weekdayOf(today)) && !isInside(p)
            : !hasEntered(p)
        )
        .map((p) => ({ auth, p }))
    );
  const upcoming = model.auths.filter(
    (a) => stateOf(a, today) === 'programada'
  );
  return h.div.class('space-y-6').children(
    AgendaSection(
      h,
      'Dentro ahora',
      inside.length,
      'Nadie de visita en este momento.',
      inside.map(({ auth, p }) =>
        h.div
          .class('flex items-center gap-3 px-4 py-3')
          .children(
            h.span.class('h-10 w-1 shrink-0 rounded-full bg-green-500'),
            h.div
              .class('min-w-0 flex-1')
              .children(
                h.p(p.name).class('truncate text-sm font-medium'),
                h
                  .p(
                    `Desde ${formatTime(p.entryAt ?? '')} · ${TYPE_LABELS[auth.type]}${auth.type === 'evento' ? ` · ${titleOf(auth)}` : ''} · Pase`
                  )
                  .class('truncate text-xs text-[#76777d]')
              ),
            StatusChip(h, 'green', 'Entró'),
            !auth.cancelled && MoreButton(h, auth.id, p.name)
          )
      )
    ),
    AgendaSection(
      h,
      'Esperados hoy',
      expected.length,
      'No esperas a nadie más hoy.',
      expected.map(({ auth, p }) =>
        ExpectedRow(
          h,
          auth,
          p.name,
          auth.type === 'evento'
            ? `Evento · ${titleOf(auth)}`
            : `${TYPE_LABELS[auth.type]} · ${auth.type === 'servicio' ? validityOf(auth, today) : 'todo el día'}`,
          p.id
        )
      )
    ),
    AgendaSection(
      h,
      'Próximos',
      upcoming.length,
      'Sin autorizaciones programadas.',
      upcoming.map((auth) =>
        ExpectedRow(
          h,
          auth,
          titleOf(auth),
          auth.type === 'evento'
            ? `${formatDay(auth.startDate, today)} · ${livePasses(auth).length} invitados`
            : `${TYPE_LABELS[auth.type]} · ${validityOf(auth, today)}`,
          auth.passes[0]?.id ?? ''
        )
      )
    )
  );
};

const Composer = (h: H) =>
  h.div
    .class(
      'fixed inset-x-0 bottom-16 z-30 mx-auto max-w-md border-t border-[#c6c6cd] bg-white/95 px-4 pt-3 pb-3 shadow-[0_-8px_20px_-12px_rgba(15,23,42,0.25)] backdrop-blur'
    )
    .children(
      h.div
        .class('mb-2 flex gap-2 overflow-x-auto pb-1')
        .children(
          FAVORITES.map((f) =>
            h.span
              .class(
                'flex shrink-0 items-center gap-1.5 rounded-full border border-[#c6c6cd] bg-white py-1 pr-3 pl-1 text-xs font-medium'
              )
              .children(
                Avatar(h, f.name, 'size-6 text-[10px]'),
                firstName(f.name),
                h.span(`· ${f.relation}`).class('opacity-60')
              )
          )
        ),
      h.div
        .class('flex items-center gap-2')
        .children(
          h.input
            .attrs({ type: 'text', placeholder: '¿A quién esperas hoy?' })
            .disabled(true)
            .class(cn(ui.input, 'h-12 flex-1 rounded-full px-5'))
            .value(''),
          h.span
            .class(
              'grid size-12 shrink-0 place-items-center rounded-full bg-[#0051d5] text-white opacity-40'
            )
            .children(Icon(h, icons.SendHorizontal, { class: tw`size-5` }))
        ),
      h.p
        .class(
          'mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#0051d5]/60'
        )
        .children(
          Icon(h, icons.SlidersHorizontal, { class: tw`size-3.5` }),
          'Más opciones: otra fecha, Evento o Servicio (fuera del prototipo)'
        )
    );

const tabs = [
  { key: 'hoy', label: 'Hoy', icon: icons.CalendarDays },
  { key: 'historial', label: 'Historial', icon: icons.History },
  { key: 'favoritos', label: 'Favoritos', icon: icons.Star },
] as const;

/* ---------- overlays every variant shares ---------- */

const PassSheet = (h: H, model: Model) => {
  const auth = authOfPass(model, model.passId);
  const p = auth?.passes.find((x) => x.id === model.passId);
  if (auth === undefined || p === undefined) return null;
  const others = auth.type === 'evento' ? livePasses(auth) : [];
  return Sheet(
    h,
    {
      title: 'Tu Pase QR',
      subtitle: `${TYPE_LABELS[auth.type]} · ${validityOf(auth, model.today)}`,
      onClose: Msg.ClosedPass(),
      z: 'z-[55]',
    },
    others.length > 1 &&
      h.div.class('-mx-1 flex gap-2 overflow-x-auto px-1').children(
        others.map((o) =>
          h.button
            .attrs({ type: 'button' })
            .class(
              cn(
                'shrink-0 rounded-full px-3 py-1 text-xs font-medium',
                o.id === p.id
                  ? 'bg-[#0051d5] text-white'
                  : 'bg-[#eff4ff] text-[#0b1c30]'
              )
            )
            .on('click', Msg.OpenedPass({ passId: o.id }))
            .children(firstName(o.name))
        )
      ),
    h.div.class('flex flex-col items-center gap-4').children(
      h.div
        .class('rounded-xl border-2 border-[#0051d5] p-2')
        .children(FakeQr(h, p.code)),
      h.div
        .class('text-center')
        .children(
          h.p(p.name).class('font-medium'),
          h
            .p(p.code)
            .class('text-sm font-semibold tracking-wider text-[#45464d]'),
          h.div.class('mt-1 flex justify-center').children(PassChip(h, p))
        ),
      h.div.class('grid w-full grid-cols-2 gap-3').children(
        h.button
          .attrs({ type: 'button' })
          .class(
            'flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#25D366] text-sm font-medium text-white active:scale-95'
          )
          .on('click', Msg.SentPass({ passId: p.id }))
          .children(Icon(h, icons.Send, { class: tw`size-4` }), 'WhatsApp'),
        h.span
          .class(
            'flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#dce9ff] text-sm font-medium'
          )
          .children(Icon(h, icons.Download, { class: tw`size-4` }), 'Guardar')
      )
    ),
    h.p
      .class(
        'rounded-lg bg-[#316bf3]/10 p-3 text-center text-xs text-[#003ea8]'
      )
      .children(
        auth.type === 'servicio'
          ? `Vale ${validityOf(auth, model.today)}. Varios ingresos por día permitido.`
          : `1 ingreso el ${formatLongDay(auth.startDate)}, todo el día.`
      )
  );
};

const ConfirmDialog = (h: H, model: Model) => {
  const confirm = model.confirm;
  const auth = findAuth(model, confirm?.authId ?? null);
  if (confirm === null || auth === undefined) return null;
  const p = auth.passes.find((x) => x.id === confirm.passId);
  const isCancel = confirm.kind === 'cancel';
  const title = isCancel
    ? `¿Cancelar ${auth.type === 'evento' ? `«${titleOf(auth)}»` : `la Autorización de ${firstName(titleOf(auth))}`}?`
    : `¿Quitar a ${p?.name ?? ''}?`;
  const lines = isCancel
    ? [...cancelConsequences(auth), 'No se puede deshacer.']
    : [
        `Su Pase (${p?.code ?? ''}) queda cancelado y el Portero lo rechazará.`,
        p?.sent === true
          ? 'Ya se lo enviaste: el enlace mostrará «Pase cancelado».'
          : 'Aún no se lo habías enviado.',
      ];
  return h.div
    .class('fixed inset-0 z-[65] grid place-items-center p-6')
    .children(
      h.button
        .attrs({ type: 'button', 'aria-label': 'Cerrar' })
        .class('absolute inset-0 bg-[#0b1c30]/55')
        .on('click', Msg.DismissedConfirm()),
      h.section
        .attrs({ role: 'alertdialog', 'aria-modal': 'true' })
        .class(
          'relative w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl'
        )
        .children(
          h.h2(title).class('text-lg font-semibold'),
          h.ul
            .class('space-y-2 text-sm text-[#45464d]')
            .children(
              lines.map((line) =>
                h.li
                  .class('flex gap-2')
                  .children(h.span('•').class('text-[#76777d]'), h.span(line))
              )
            ),
          h.div.class('grid grid-cols-2 gap-3 pt-1').children(
            h.button
              .attrs({ type: 'button' })
              .class(ui.ghostButton)
              .on('click', Msg.DismissedConfirm())
              .children(isCancel ? 'Volver' : 'No quitar'),
            h.button
              .attrs({ type: 'button' })
              .class(
                'flex h-11 items-center justify-center rounded-lg bg-[#ba1a1a] px-4 text-sm font-medium text-white active:scale-[0.98]'
              )
              .on('click', Msg.Confirmed())
              .children(isCancel ? 'Sí, cancelar' : 'Quitar')
          )
        )
    );
};

const SendListSheet = (h: H, model: Model) => {
  const list = model.sendList;
  const auth = findAuth(model, list?.authId ?? null);
  if (list === null || auth === undefined) return null;
  const passes = auth.passes.filter((p) => list.passIds.includes(p.id));
  const pending = passes.filter((p) => !p.sent);
  const isNew = list.reason === 'new';
  return Sheet(
    h,
    {
      title: isNew ? 'Envía los Pases nuevos' : 'Avisa del cambio de fecha',
      subtitle: titleOf(auth),
      onClose: Msg.ClosedSendList(),
      z: 'z-[56]',
    },
    h.p
      .class('text-sm text-[#45464d]')
      .children(
        isNew
          ? 'Cada invitado nuevo tiene su propio Pase. Envíalo por WhatsApp; los demás invitados no reciben nada.'
          : `El enlace no cambia: la página del Pase ya muestra ${validityOf(auth, model.today).toLowerCase()}. Avisa a quienes ya lo tienen.`
      ),
    h.ul
      .class(cn(ui.card, 'divide-y divide-[#c6c6cd] overflow-hidden'))
      .children(
        passes.map((p) =>
          h.li.class('flex items-center gap-3 px-4 py-3').children(
            Avatar(h, p.name, 'size-9'),
            h.div
              .class('min-w-0 flex-1')
              .children(
                h.p(p.name).class('truncate text-sm font-medium'),
                h.p(p.code).class('text-xs text-[#76777d]')
              ),
            p.sent
              ? h.span
                  .class(
                    'flex items-center gap-1 text-xs font-semibold text-green-700'
                  )
                  .children(
                    Icon(h, icons.Check, { class: tw`size-4` }),
                    isNew ? 'Enviado' : 'Avisado'
                  )
              : h.button
                  .attrs({ type: 'button' })
                  .class(ui.pillAction)
                  .on('click', Msg.SentPass({ passId: p.id }))
                  .children(isNew ? 'Enviar' : 'Avisar')
          )
        )
      ),
    pending.length > 1 &&
      h.button
        .attrs({ type: 'button' })
        .class(cn(ui.actionButton, 'w-full'))
        .on('click', Msg.SentAll())
        .children(
          Icon(h, icons.Send, { class: tw`size-4` }),
          isNew
            ? `Enviar a los ${pending.length}`
            : `Avisar a los ${pending.length}`
        ),
    h.button
      .attrs({ type: 'button' })
      .class(cn(ui.ghostButton, 'w-full'))
      .on('click', Msg.ClosedSendList())
      .children(pending.length === 0 ? 'Listo' : 'Más tarde')
  );
};

const SimulationBar = (h: H, model: Model) => {
  const rosa = model.auths
    .find((a) => a.id === 'a-rosa')
    ?.passes.find((p) => p.id === 'p-rosa');
  const canEnter =
    rosa !== undefined && !hasEntered(rosa) && model.today === TODAY;
  const button = tw`rounded-full px-2.5 py-1 text-[11px] font-semibold hover:bg-white/15 disabled:opacity-40`;
  return h.div
    .attrs({ role: 'toolbar', 'aria-label': 'Simular' })
    .class(
      'mx-auto flex max-w-md items-center gap-0.5 bg-zinc-950 px-2 py-1 text-white'
    )
    .children(
      h
        .span('Simular')
        .class(
          'px-2 text-[10px] font-bold tracking-wider text-white/60 uppercase'
        ),
      h.button
        .attrs({
          type: 'button',
          title: 'El Portero registra el Ingreso de Rosa',
        })
        .disabled(!canEnter)
        .class(button)
        .on('click', Msg.SimulatedEntry())
        .children('+ Ingreso de Rosa'),
      h.button
        .attrs({ type: 'button', title: 'Pasa la medianoche: lo de hoy vence' })
        .disabled(model.today !== TODAY)
        .class(button)
        .on('click', Msg.SimulatedMidnight())
        .children('Medianoche'),
      h.button
        .attrs({ type: 'button', 'aria-label': 'Reiniciar' })
        .class(button)
        .on('click', Msg.Reset())
        .children(Icon(h, icons.RefreshCw, { class: tw`size-3.5` }))
    );
};

/** `/sandbox/prototype-editar-autorizacion?variant=A|B|C`. */
export const EditPrototypePageNoDeps = Html.component({
  name: 'EditPrototypePage',
  props: Schema.Struct({ variant: Schema.String }),
  model: EditPrototypeModel,
  message: Msg,
}).make({
  init,
  update: {
    SelectedTab: ($, { tab }) => $.evolve({ tab }),
    OpenedManage: ($, { id }) =>
      $.props.variant === 'B'
        ? $.evolve({ detailId: id, draft: null })
        : $.evolve({ manageId: id }),
    ClosedManage: ($) => $.evolve({ manageId: null }),
    ClosedDetail: ($) => $.evolve({ detailId: null, draft: null }),
    StartedEdit: ($, { id, part }) => {
      const auth = findAuth($.model, id);
      if (auth === undefined) return $.model;
      // `all-add` is A's form with an empty new-guest row ready (variant D).
      const isAllAdd = part === 'all-add';
      const opened = draftOf(auth, isAllAdd ? 'all' : part);
      const base = isAllAdd
        ? {
            ...opened,
            guests: [
              ...opened.guests,
              { passId: null, name: '', document: '' },
            ],
          }
        : opened;
      const guestId = part.startsWith('guest:') ? part.slice(6) : null;
      const guest = auth.passes.find((p) => p.id === guestId);
      const draft =
        guest === undefined
          ? base
          : { ...base, name: guest.name, document: guest.document };
      return $.evolve({ draft });
    },
    CancelledEdit: ($) => $.evolve({ draft: null }),
    ChangedField: ($, { field, value }) =>
      $.model.draft === null
        ? $.model
        : $.evolve({
            draft: { ...$.model.draft, [field]: value, error: null },
          }),
    ToggledWeekday: ($, { day }) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      const weekdays = draft.weekdays.includes(day)
        ? draft.weekdays.filter((d) => d !== day)
        : [...draft.weekdays, day];
      return $.evolve({ draft: { ...draft, weekdays, error: null } });
    },
    ChangedGuest: ($, { index, field, value }) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      return $.evolve({
        draft: {
          ...draft,
          error: null,
          guests: draft.guests.map((g, i) =>
            i === index ? { ...g, [field]: value } : g
          ),
        },
      });
    },
    AddedGuestRow: ($) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      return $.evolve({
        draft: {
          ...draft,
          guests: [...draft.guests, { passId: null, name: '', document: '' }],
        },
      });
    },
    RemovedGuestRow: ($, { index }) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      return $.evolve({
        draft: { ...draft, guests: draft.guests.filter((_, i) => i !== index) },
      });
    },
    AddedFavorite: ($, { name, document }) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      return $.evolve({
        draft: {
          ...draft,
          error: null,
          guests: [
            ...draft.guests.filter((g) => g.name.trim() !== ''),
            { passId: null, name, document },
          ],
        },
      });
    },
    ToggledRemoved: ($, { passId }) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      const removed = draft.removed.includes(passId)
        ? draft.removed.filter((id) => id !== passId)
        : [...draft.removed, passId];
      return $.evolve({ draft: { ...draft, removed, error: null } });
    },
    SavedEdit: ($) => {
      const draft = $.model.draft;
      if (draft === null) return $.model;
      const result = saveDraft($.model, draft);
      if ('error' in result)
        return $.evolve({ draft: { ...draft, error: result.error ?? null } });
      const t = showToast($, result.toast);
      return $.evolve({
        auths: result.auths,
        sendList: result.sendList,
        seq: result.seq,
        draft: null,
        manageId: null,
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    AskedCancel: ($, { id }) =>
      $.evolve({ confirm: { kind: 'cancel', authId: id, passId: null } }),
    AskedRemove: ($, { authId, passId }) =>
      $.evolve({ confirm: { kind: 'remove', authId, passId } }),
    Confirmed: ($) => {
      const confirm = $.model.confirm;
      if (confirm === null) return $.model;
      const auth = findAuth($.model, confirm.authId);
      if (auth === undefined) return $.evolve({ confirm: null });
      const isCancel = confirm.kind === 'cancel';
      const p = auth.passes.find((x) => x.id === confirm.passId);
      const t = showToast(
        $,
        isCancel
          ? `Autorización cancelada: ${titleOf(auth)}.`
          : `${p?.name ?? ''} ya no está invitado. Su Pase quedó cancelado.`
      );
      return $.evolve({
        auths: (auths) =>
          auths.map((a) =>
            a.id !== auth.id
              ? a
              : isCancel
                ? { ...a, cancelled: true }
                : {
                    ...a,
                    passes: a.passes.map((x) =>
                      x.id === confirm.passId ? { ...x, cancelled: true } : x
                    ),
                  }
          ),
        confirm: null,
        manageId: null,
        draft: isCancel ? null : $.model.draft,
        detailId: isCancel ? null : $.model.detailId,
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    DismissedConfirm: ($) => $.evolve({ confirm: null }),
    OpenedPass: ($, { passId }) => $.evolve({ passId }),
    ClosedPass: ($) => $.evolve({ passId: null }),
    SentPass: ($, { passId }) => {
      const auth = authOfPass($.model, passId);
      const p = auth?.passes.find((x) => x.id === passId);
      const t = showToast(
        $,
        `Abriría WhatsApp con el mensaje para ${firstName(p?.name ?? '')} (simulado).`
      );
      return $.evolve({
        auths: (auths) =>
          auths.map((a) => ({
            ...a,
            passes: a.passes.map((x) =>
              x.id === passId ? { ...x, sent: true } : x
            ),
          })),
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    SentAll: ($) => {
      const list = $.model.sendList;
      if (list === null) return $.model;
      const t = showToast(
        $,
        `Abriría WhatsApp ${list.passIds.length} veces, una por invitado (simulado).`
      );
      return $.evolve({
        auths: (auths) =>
          auths.map((a) => ({
            ...a,
            passes: a.passes.map((x) =>
              list.passIds.includes(x.id) ? { ...x, sent: true } : x
            ),
          })),
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    ClosedSendList: ($) => $.evolve({ sendList: null }),
    SimulatedEntry: ($) => {
      const t = showToast(
        $,
        'Llegó Rosa Martínez · Ingreso 3:42 p. m. con Pase.'
      );
      return $.evolve({
        auths: (auths) =>
          auths.map((a) => ({
            ...a,
            passes: a.passes.map((x) =>
              x.id === 'p-rosa'
                ? { ...x, entryAt: '15:42', entryDay: $.model.today }
                : x
            ),
          })),
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    SimulatedMidnight: ($) => {
      const t = showToast($, 'Medianoche: ahora es domingo 13 de diciembre.');
      return $.evolve({
        today: addDays(TODAY, 1),
        toast: t.toast,
        toastId: t.toastId,
      }).run(t.command);
    },
    Reset: () => init(),
    ClearedToast: ($, { toastId }) =>
      toastId === $.model.toastId ? $.evolve({ toast: null }) : $.model,
    CycledVariant: ($, { delta }) => {
      const index = VARIANTS.findIndex(({ key }) => key === $.props.variant);
      const next =
        VARIANTS[
          (Math.max(0, index) + delta + VARIANTS.length) % VARIANTS.length
        ];
      if (next === undefined) return $.model;
      return $.evolve({ manageId: null, detailId: null, draft: null }).run(
        AppNavigation.SandboxPrototypeEditarAutorizacion.replace({
          search: { variant: next.key },
        }).pipe(Command.asNoop)
      );
    },
  },
  subscriptions: () => [
    HtmlSubscription.shortcuts([
      { key: 'ArrowLeft', message: Msg.CycledVariant({ delta: -1 }) },
      { key: 'ArrowRight', message: Msg.CycledVariant({ delta: 1 }) },
    ]),
  ],
  view: (h, model) => {
    const { variant } = h.props;
    const overlays =
      variant === 'B'
        ? VariantB(h, model)
        : variant === 'C'
          ? VariantC(h, model)
          : variant === 'D'
            ? VariantD(h, model)
            : VariantA(h, model);
    const dayLabel =
      model.today === TODAY
        ? 'sábado 12 de diciembre'
        : 'domingo 13 de diciembre';
    const content =
      model.tab === 'hoy'
        ? Agenda(h, model)
        : h.div
            .class(cn(ui.card, 'px-6 py-16 text-center text-sm text-[#76777d]'))
            .children('Fuera del prototipo: vuelve a Hoy.');

    return h.div.class(cn(ui.page, 'min-h-dvh')).children(
      SimulationBar(h, model),
      h.div
        .class(
          cn(
            'relative mx-auto min-h-dvh max-w-md bg-[#f8f9ff]',
            model.tab === 'hoy' ? 'pb-56' : 'pb-24'
          )
        )
        .children(
          h.header
            .class(
              'sticky top-0 z-30 flex items-center justify-between border-b border-[#c6c6cd] bg-[#f8f9ff]/95 px-5 py-3 backdrop-blur'
            )
            .children(
              h.div.children(
                h
                  .p(dayLabel)
                  .class(
                    'text-xs font-semibold tracking-wider text-[#76777d] uppercase'
                  ),
                h.h1(APARTMENT).class('text-lg font-semibold'),
                h.p(UNIT_NAME).class('sr-only')
              ),
              h.span
                .class('relative grid size-10 place-items-center rounded-full')
                .children(Icon(h, icons.Bell, { class: tw`size-5` }))
            ),
          h.main.class('space-y-6 px-4 pt-4').children(content),
          model.tab === 'hoy' && Composer(h),
          h.nav
            .attr('aria-label', 'Secciones del Residente')
            .class(
              'fixed inset-x-0 bottom-0 z-40 mx-auto grid h-16 max-w-md grid-cols-3 border-t border-[#c6c6cd] bg-[#131b2e] pb-[env(safe-area-inset-bottom)] text-[#bec6e0]'
            )
            .children(
              tabs.map((tab) =>
                h.button
                  .attrs({
                    type: 'button',
                    'aria-current': model.tab === tab.key ? 'page' : undefined,
                  })
                  .class(
                    cn(
                      'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
                      model.tab === tab.key && 'text-white'
                    )
                  )
                  .on('click', Msg.SelectedTab({ tab: tab.key }))
                  .children(
                    Icon(h, tab.icon, {
                      class: cn(
                        'size-5',
                        model.tab === tab.key && 'text-[#b4c5ff]'
                      ),
                    }),
                    tab.label
                  )
              )
            )
        ),
      overlays,
      PassSheet(h, model),
      SendListSheet(h, model),
      ConfirmDialog(h, model),
      model.toast !== null &&
        h.div
          .attr('role', 'status')
          .class(
            'fixed top-14 left-1/2 z-[70] flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 items-start gap-2 rounded-lg bg-[#0b1c30] px-3 py-2.5 text-sm text-white shadow-lg'
          )
          .children(
            Icon(h, icons.CircleCheck, {
              class: tw`mt-0.5 size-4 shrink-0 text-green-400`,
            }),
            h.span(model.toast)
          ),
      PrototypeSwitcher(h, {
        variants: VARIANTS,
        current: variant,
        onPrevious: Msg.CycledVariant({ delta: -1 }),
        onNext: Msg.CycledVariant({ delta: 1 }),
      })
    );
  },
});

export const EditPrototypePage = EditPrototypePageNoDeps.pipe(
  Component.provide([Router.Replace.layer])
);
