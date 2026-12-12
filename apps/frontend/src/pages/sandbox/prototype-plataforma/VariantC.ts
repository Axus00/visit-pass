/*
 * PROTOTYPE, throwaway (#47). Variant C, "Tablero y alta guiada": the list is
 * a board with two columns, En preparación and Operando, and each card names
 * its next step. Nueva unidad is a full page with a live preview of the unit
 * and of the Invitación. The detail is a vertical checklist of steps
 * (Administrador, the four legal groups, Habilitar operación) where one step
 * is open at a time.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Badge, Button, Card, Icon, cn, icons, tw } from '@repo/ui';

import { BrandMark } from '#shell/components/Brand';

import {
  APPROVAL_BODY_OPTIONS,
  CONTRACT_OPTIONS,
  LEGAL_GROUPS,
  LEGAL_LABELS,
  LegalFieldName,
  StageMessage,
  type StageModel,
  type Unit,
  formatDate,
  formatGroupingWord,
  formatIsoDate,
  isInvitationExpired,
  missingLegalFields,
  selectedUnit,
} from './model.ts';
import {
  AdminList,
  BLOCKED_NOTICE,
  ContractHistory,
  CreateUnitFields,
  ImmutableSlug,
  InviteAdminButton,
  LegalActions,
  LegalGroupFields,
  NoticeList,
  PlatformUserMenu,
  ProgressRing,
  SaveHint,
  UnitStatusBadge,
} from './parts.ts';

type H = Html.H<StageMessage>;

/** A saved legal value as the step summary shows it. */
const formatLegalValue = (name: LegalFieldName, value: string) => {
  if (value === '') return '';
  if (name === 'retentionMonths') return `${value} meses`;
  if (name === 'approvalDate' || name === 'contractSignedAt')
    return formatIsoDate(value);
  const options =
    name === 'approvalBody'
      ? APPROVAL_BODY_OPTIONS
      : name === 'contractVersion'
        ? CONTRACT_OPTIONS
        : [];
  return options.find((option) => option.value === value)?.label ?? value;
};
const TOTAL = LegalFieldName.literals.length;

/** What the Superadmin should do next for a unit, in plain words. */
const nextStep = (unit: Unit) => {
  if (unit.status === 'operating') {
    const active = unit.administrators.filter(
      ({ status }) => status === 'active'
    ).length;
    return `Aviso v${unit.notices[0]?.version ?? 1} · ${active} ${active === 1 ? 'Administrador activo' : 'Administradores activos'}`;
  }
  const expired = unit.administrators.find(isInvitationExpired);
  if (expired) return 'Siguiente: reenviar la Invitación vencida';
  const missing = missingLegalFields(unit.legal);
  if (missing.length > 0)
    return `Siguiente: ${LEGAL_LABELS[missing[0]!]}${missing.length > 1 ? ` y ${missing.length - 1} más` : ''}`;
  return 'Siguiente: habilitar operación';
};

const TopBar = (h: H) =>
  h.header
    .class('sticky top-0 z-20 border-b bg-background/90 backdrop-blur-md')
    .children(
      h.div
        .class(
          'mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6'
        )
        .children(
          h.div
            .class('flex items-center gap-3')
            .children(
              BrandMark(h, { subtitle: null }),
              Badge(h, { variant: 'secondary' }).children('Plataforma')
            ),
          h.div
            .class('flex items-center gap-2')
            .children(
              Button(h, { size: 'sm' })
                .on('click', StageMessage.ClickedNewUnit())
                .children(
                  Icon(h, icons.Plus),
                  h.span.class('hidden sm:inline').children('Nueva unidad')
                ),
              PlatformUserMenu(h)
            )
        )
    );

const BoardCard = (h: H, unit: Unit) => {
  const done = TOTAL - missingLegalFields(unit.legal).length;
  const isAttention =
    unit.status === 'preparing' &&
    unit.administrators.some(isInvitationExpired);
  return h.li.key(unit.slug).children(
    Card(h, {
      class: cn(
        'relative flex-row items-center gap-3 px-4 py-4 hover:bg-muted/40',
        isAttention && 'ring-destructive/40'
      ),
    }).children(
      unit.status === 'operating'
        ? h.span
            .class(
              'grid size-10 shrink-0 place-items-center rounded-full bg-success/15 text-success'
            )
            .children(Icon(h, icons.CircleCheck, { class: tw`size-5` }))
        : ProgressRing(h, done, TOTAL),
      h.div.class('flex min-w-0 flex-1 flex-col gap-0.5').children(
        h.button
          .attr('type', 'button')
          .class(
            'truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring'
          )
          .on('click', StageMessage.ClickedUnit({ slug: unit.slug }))
          .children(unit.name),
        ImmutableSlug(h, unit.slug),
        h.p
          .class(
            cn(
              'text-xs',
              isAttention ? 'text-destructive' : 'text-muted-foreground'
            )
          )
          .children(nextStep(unit))
      ),
      Icon(h, icons.ChevronRight, { class: tw`size-4 text-muted-foreground` })
    )
  );
};

const Board = (h: H, model: StageModel) => {
  if (model.units.length === 0)
    return h.div
      .class(
        'mx-auto flex max-w-2xl flex-col items-center gap-8 px-4 py-16 text-center'
      )
      .children(
        h.span
          .class(
            'grid size-14 place-items-center rounded-2xl bg-secondary text-primary'
          )
          .children(Icon(h, icons.Building2, { class: tw`size-7` })),
        h.div.children(
          h.h1
            .class('text-2xl font-semibold tracking-tight')
            .children('Aún no hay Unidades residenciales'),
          h.p
            .class('mt-2 text-muted-foreground')
            .children('El alta de una unidad tiene tres pasos.')
        ),
        h.ol.class('grid w-full gap-3 text-left sm:grid-cols-3').children(
          [
            ['Crear', 'Nombre, slug, Agrupación y el primer Administrador.'],
            [
              'Cargar datos legales',
              'Responsable, atención, retención y contrato.',
            ],
            ['Habilitar', 'Publica la v1 del Aviso y activa la operación.'],
          ].map(([title, text], i) =>
            h.li
              .key(title!)
              .class('rounded-xl border p-4')
              .children(
                h.p
                  .class('text-xs font-semibold text-muted-foreground')
                  .children(`Paso ${i + 1}`),
                h.p.class('font-medium').children(title!),
                h.p.class('text-sm text-muted-foreground').children(text!)
              )
          )
        ),
        Button(h, { size: 'lg' })
          .on('click', StageMessage.ClickedNewUnit())
          .children(Icon(h, icons.Plus), 'Crear la primera unidad')
      );

  const column = (title: string, units: ReadonlyArray<Unit>, hint: string) =>
    h.section
      .class('flex flex-col gap-3 rounded-2xl bg-muted/40 p-3')
      .children(
        h.header
          .class('flex items-baseline justify-between px-1')
          .children(
            h.h2
              .class('font-semibold')
              .children(
                title,
                h.span
                  .class('ml-2 text-sm font-normal text-muted-foreground')
                  .children(String(units.length))
              ),
            h.p.class('text-xs text-muted-foreground').children(hint)
          ),
        units.length === 0
          ? h.p
              .class('px-1 py-6 text-center text-sm text-muted-foreground')
              .children('Ninguna')
          : h.ul
              .class('flex flex-col gap-2')
              .children(units.map((unit) => BoardCard(h, unit)))
      );

  return h.div
    .class('mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6')
    .children(
      h.h1
        .class('text-2xl font-semibold tracking-tight')
        .children('Unidades residenciales'),
      h.div.class('grid items-start gap-4 md:grid-cols-2').children(
        column(
          'En preparación',
          model.units.filter(({ status }) => status === 'preparing'),
          'Sin Autorizaciones, Turnos ni Ingresos'
        ),
        column(
          'Operando',
          model.units.filter(({ status }) => status === 'operating'),
          'Cada cambio legal publica versión'
        )
      )
    );
};

const CreatePage = (h: H, model: StageModel) => {
  const { name, slug, groupingWord, adminName, adminEmail } =
    model.createForm.values;
  const preview = Card(h, { class: tw`gap-4 p-5` }).children(
    h.p
      .class(
        'text-xs font-semibold tracking-wide text-muted-foreground uppercase'
      )
      .children('Así quedará'),
    h.div
      .class('flex items-center gap-3')
      .children(
        ProgressRing(h, 1, TOTAL),
        h.div
          .class('min-w-0')
          .children(
            h.p
              .class('truncate font-medium')
              .children(name || 'Nombre visible'),
            ImmutableSlug(h, slug || 'slug')
          )
      ),
    h.div
      .class('flex flex-wrap gap-2')
      .children(
        Badge(h, { variant: 'warning' }).children('En preparación'),
        groupingWord !== '' &&
          Badge(h, { variant: 'outline' }).children(
            groupingWord === 'ninguna'
              ? 'Sin Agrupación'
              : formatGroupingWord(groupingWord as 'torre')
          )
      ),
    h.div
      .class('rounded-lg border bg-muted/40 p-3 text-sm')
      .children(
        h.p
          .class('flex items-center gap-2 text-xs text-muted-foreground')
          .children(Icon(h, icons.Send, { class: tw`size-3.5` }), 'Invitación'),
        h.p
          .class('font-medium')
          .children(
            `${adminName || 'Nombre'}, te invitaron a administrar ${name || 'la unidad'} en Visit Pass`
          ),
        h.p
          .class('text-muted-foreground')
          .children(
            `Para: ${adminEmail || 'correo@…'} · vence en 30 días. Inicia sesión con este correo y acepta la Invitación.`
          )
      )
  );
  return h.div
    .class('mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6')
    .children(
      h.button
        .attr('type', 'button')
        .class(
          'flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground'
        )
        .on('click', StageMessage.ClosedCreate())
        .children(
          Icon(h, icons.ArrowLeft, { class: tw`size-4` }),
          'Unidades residenciales'
        ),
      h.h1
        .class('text-2xl font-semibold tracking-tight')
        .children('Nueva Unidad residencial'),
      h.div
        .class('grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]')
        .children(
          h.form
            .class('flex flex-col gap-6')
            .on('submit', StageMessage.SubmittedCreate())
            .children(
              CreateUnitFields(h, model),
              h.div
                .class('flex justify-end gap-2')
                .children(
                  Button(h, { variant: 'outline' })
                    .on('click', StageMessage.ClosedCreate())
                    .children('Cancelar'),
                  Button(h, { type: 'submit' }).children('Crear e invitar')
                )
            ),
          h.aside.class('lg:sticky lg:top-24').children(preview)
        )
    );
};

type StepState = 'done' | 'todo' | 'alert' | 'locked';

const Step = (
  h: H,
  model: StageModel,
  options: {
    readonly key: string;
    readonly index: number;
    readonly title: string;
    readonly summary: string;
    readonly state: StepState;
    readonly last?: boolean;
  },
  body: View.Input<StageMessage>
) => {
  const open = model.openStep === options.key;
  const marker = {
    done: h.span
      .class(
        'grid size-8 place-items-center rounded-full bg-success text-white'
      )
      .children(Icon(h, icons.Check, { class: tw`size-4` })),
    todo: h.span
      .class(
        'grid size-8 place-items-center rounded-full border-2 border-warning bg-background text-sm font-semibold'
      )
      .children(String(options.index)),
    alert: h.span
      .class(
        'grid size-8 place-items-center rounded-full bg-destructive text-white'
      )
      .children(Icon(h, icons.TriangleAlert, { class: tw`size-4` })),
    locked: h.span
      .class(
        'grid size-8 place-items-center rounded-full bg-muted text-muted-foreground'
      )
      .children(Icon(h, icons.Lock, { class: tw`size-4` })),
  }[options.state];
  return h.li
    .key(options.key)
    .class('relative flex gap-4')
    .children(
      h.div
        .class('flex flex-col items-center')
        .children(
          marker,
          options.last !== true && h.span.class('mt-1 w-px flex-1 bg-border')
        ),
      h.div.class('flex min-w-0 flex-1 flex-col gap-3 pb-6').children(
        h.button
          .attrs({ type: 'button', 'aria-expanded': `${open}` })
          .class('flex w-full items-start justify-between gap-3 text-left')
          .on('click', StageMessage.ToggledStep({ step: options.key }))
          .children(
            h.span
              .class('flex min-w-0 flex-col')
              .children(
                h.span.class('font-medium').children(options.title),
                h.span
                  .class(
                    cn(
                      'text-sm',
                      options.state === 'alert'
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                    )
                  )
                  .children(options.summary)
              ),
            Icon(h, open ? icons.ChevronUp : icons.ChevronDown, {
              class: tw`mt-1 size-4 shrink-0 text-muted-foreground`,
            })
          ),
        open && h.div.class('rounded-xl border bg-card p-4').children(body)
      )
    );
};

const Detail = (h: H, model: StageModel, unit: Unit) => {
  const missing = missingLegalFields(unit.legal);
  const expired = unit.administrators.some(isInvitationExpired);
  const active = unit.administrators.filter(
    ({ status }) => status === 'active'
  ).length;
  const pending = unit.administrators.filter(
    ({ status }) => status === 'pending'
  ).length;
  const isOperating = unit.status === 'operating';

  const legalStep = (group: (typeof LEGAL_GROUPS)[number], index: number) => {
    const groupMissing = group.fields.filter((name) => missing.includes(name));
    return Step(
      h,
      model,
      {
        key: group.key,
        index,
        title: group.title,
        summary:
          groupMissing.length === 0
            ? group.fields
                .map((name) => formatLegalValue(name, unit.legal[name]))
                .filter((value) => value !== '')
                .slice(0, 2)
                .join(' · ')
            : `Falta: ${groupMissing.map((name) => LEGAL_LABELS[name]).join(', ')}`,
        state: groupMissing.length === 0 ? 'done' : 'todo',
      },
      h.form
        .class('flex flex-col gap-4')
        .on('submit', StageMessage.SubmittedLegal())
        .children(
          h.p
            .class('text-sm text-muted-foreground')
            .children(group.description),
          LegalGroupFields(h, model, group.key),
          group.key === 'aprobacion' && ContractHistory(h, unit),
          SaveHint(h, unit),
          LegalActions(h, model, unit)
        )
    );
  };

  const steps = [
    Step(
      h,
      model,
      {
        key: 'created',
        index: 1,
        title: 'Unidad creada',
        summary: `${formatDate(unit.createdAt)} · ${formatGroupingWord(unit.groupingWord)}`,
        state: 'done',
      },
      h.dl
        .class('grid gap-2 text-sm sm:grid-cols-2')
        .children(
          h.div.children(
            h.dt.class('text-muted-foreground').children('Slug (inmutable)'),
            h.dd.children(ImmutableSlug(h, unit.slug))
          ),
          h.div.children(
            h.dt.class('text-muted-foreground').children('Apartamentos'),
            h.dd.children(`${unit.apartments} (los carga el Administrador)`)
          )
        )
    ),
    Step(
      h,
      model,
      {
        key: 'admins',
        index: 2,
        title: 'Administradores',
        summary: expired
          ? 'La Invitación venció: reenvíala o invita a otra persona'
          : active > 0
            ? `${active} activo${active === 1 ? '' : 's'}${pending > 0 ? ` · ${pending} pendiente${pending === 1 ? '' : 's'}` : ''}`
            : 'Invitación pendiente de aceptar',
        state: expired ? 'alert' : active > 0 ? 'done' : 'todo',
      },
      h.div
        .class('flex flex-col gap-3')
        .children(
          AdminList(h, unit),
          h.div.class('flex justify-end').children(InviteAdminButton(h))
        )
    ),
    ...LEGAL_GROUPS.map((group, i) => legalStep(group, i + 3)),
    Step(
      h,
      model,
      {
        key: 'enable',
        index: 7,
        title: isOperating
          ? 'Operando · Versiones del Aviso'
          : 'Habilitar operación',
        summary: isOperating
          ? `Desde el ${formatDate(unit.operatingSince ?? 0)} · vigente v${unit.notices[0]?.version ?? 1}`
          : missing.length > 0
            ? `Se activa con los datos legales completos (faltan ${missing.length})`
            : 'Listo para publicar la v1 del Aviso',
        state: isOperating ? 'done' : missing.length > 0 ? 'locked' : 'todo',
        last: true,
      },
      isOperating
        ? NoticeList(h, unit)
        : h.div.class('flex flex-col gap-3').children(
            h.p
              .class('text-sm text-muted-foreground')
              .children(
                'Habilitar publica la v1 del Aviso de privacidad y de la Política de tratamiento y activa las Autorizaciones, los Turnos y los Ingresos. No se puede deshacer.'
              ),
            h.p
              .class(
                'rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs'
              )
              .children(`Hoy los miembros ven: "${BLOCKED_NOTICE}"`),
            h.div.class('flex justify-end').children(
              Button(h, { disabled: missing.length > 0 })
                .on('click', StageMessage.ClickedEnable())
                .children('Revisar el Aviso y habilitar')
            )
          )
    ),
  ];

  return h.div
    .class('mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6')
    .children(
      h.button
        .attr('type', 'button')
        .class(
          'flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground'
        )
        .on('click', StageMessage.ClickedBackToList())
        .children(
          Icon(h, icons.ArrowLeft, { class: tw`size-4` }),
          'Unidades residenciales'
        ),
      h.header
        .class('flex items-center gap-4')
        .children(
          isOperating
            ? h.span
                .class(
                  'grid size-12 shrink-0 place-items-center rounded-full bg-success/15 text-success'
                )
                .children(Icon(h, icons.CircleCheck, { class: tw`size-6` }))
            : ProgressRing(h, TOTAL - missing.length, TOTAL),
          h.div
            .class('flex min-w-0 flex-col gap-1')
            .children(
              h.div
                .class('flex flex-wrap items-center gap-2')
                .children(
                  h.h1
                    .class('text-2xl font-semibold tracking-tight')
                    .children(unit.name),
                  UnitStatusBadge(h, unit)
                ),
              ImmutableSlug(h, unit.slug)
            )
        ),
      h.ol.class('flex flex-col').children(steps)
    );
};

export const VariantC = (
  h: H,
  model: StageModel,
  _options: { readonly mobile: boolean }
) => {
  const unit = selectedUnit(model);
  const content = model.creating
    ? CreatePage(h, model)
    : unit
      ? Detail(h, model, unit)
      : Board(h, model);
  return h.div
    .class('min-h-dvh bg-background pb-28 text-foreground')
    .children(TopBar(h), h.main.children(content));
};
