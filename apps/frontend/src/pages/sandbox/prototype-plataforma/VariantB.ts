/*
 * PROTOTYPE, throwaway (#47). Variant B, "Lista y detalle": a navy top bar
 * and two panes. The left pane lists the units with search, a state filter
 * and each unit's progress; the right pane shows the chosen unit as one long
 * page (Administradores, Datos legales, Versiones del Aviso) beside a sticky
 * "Para habilitar" checklist. Nueva unidad opens in the right pane. On phones
 * the panes take turns.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Badge, Button, Icon, Input, cn, icons, tw } from '@repo/ui';

import { EmptyState } from '#common/components/PageParts';
import { BrandMark } from '#shell/components/Brand';

import {
  LEGAL_GROUPS,
  LEGAL_LABELS,
  LegalFieldName,
  type ListFilter,
  StageMessage,
  type StageModel,
  type Unit,
  adminSummary,
  formatDate,
  formatGroupingWord,
  missingLegalFields,
  selectedUnit,
} from './model.ts';
import {
  AdminList,
  ContractHistory,
  CreateUnitFields,
  ImmutableSlug,
  InviteAdminButton,
  LegalActions,
  LegalGroupFields,
  NoticeList,
  PlatformUserMenu,
  SaveHint,
  UnitStatusBadge,
} from './parts.ts';

type H = Html.H<StageMessage>;
const TOTAL = LegalFieldName.literals.length;

const FILTERS: ReadonlyArray<{ value: ListFilter; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'preparing', label: 'En preparación' },
  { value: 'operating', label: 'Operando' },
];

const ProgressBar = (h: H, unit: Unit) => {
  const missing = missingLegalFields(unit.legal).length;
  const done = TOTAL - missing;
  if (unit.status === 'operating')
    return h.p
      .class('text-xs text-muted-foreground')
      .children(
        `Operando · Aviso v${unit.notices[0]?.version ?? 1} · ${unit.apartments} Apartamentos`
      );
  return h.div
    .class('flex items-center gap-2')
    .children(
      h.div
        .class('h-1.5 flex-1 overflow-hidden rounded-full bg-muted')
        .children(
          h.div
            .class(
              cn(
                'h-full rounded-full',
                missing === 0 ? 'bg-success' : 'bg-warning'
              )
            )
            .style({ width: `${(done / TOTAL) * 100}%` })
        ),
      h.span
        .class('text-xs text-muted-foreground tabular-nums')
        .children(missing === 0 ? 'Lista' : `Faltan ${missing}`)
    );
};

const UnitListPane = (h: H, model: StageModel) => {
  const query = model.query.trim().toLowerCase();
  const count = (filter: ListFilter) =>
    model.units.filter(({ status }) => filter === 'all' || status === filter)
      .length;
  const units = model.units.filter(
    (unit) =>
      (model.filter === 'all' || unit.status === model.filter) &&
      (query === '' ||
        unit.name.toLowerCase().includes(query) ||
        unit.slug.includes(query))
  );
  return h.div.class('flex flex-col gap-4 p-4').children(
    h.div
      .class('flex items-center justify-between gap-2')
      .children(
        h.h1.class('text-lg font-semibold').children('Unidades residenciales'),
        Button(h, { size: 'sm' })
          .on('click', StageMessage.ClickedNewUnit())
          .children(Icon(h, icons.Plus), 'Nueva')
      ),
    model.units.length > 0 &&
      h.label.class('relative block').children(
        Icon(h, icons.Search, {
          class: tw`absolute top-2.5 left-2.5 size-4 text-muted-foreground`,
        }),
        Input(h, { class: tw`pl-8` })
          .attrs({
            type: 'search',
            placeholder: 'Buscar por nombre o slug',
            'aria-label': 'Buscar Unidades residenciales',
          })
          .value(model.query)
          .on('input', ({ value }) => StageMessage.ChangedQuery({ value }))
      ),
    model.units.length > 0 &&
      h.div
        .attr('role', 'group')
        .attr('aria-label', 'Filtrar por estado')
        .class('flex gap-1 rounded-lg bg-muted p-1')
        .children(
          FILTERS.map(({ value, label }) =>
            h.button
              .key(value)
              .attrs({
                type: 'button',
                'aria-pressed': `${model.filter === value}`,
              })
              .class(
                cn(
                  'flex-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground',
                  model.filter === value &&
                    'bg-background text-foreground shadow-sm'
                )
              )
              .on('click', StageMessage.ChangedFilter({ value }))
              .children(`${label} ${count(value)}`)
          )
        ),
    model.units.length === 0
      ? EmptyState(h, {
          icon: icons.Building2,
          title: 'Aún no hay Unidades residenciales',
          description: 'Crea la primera con "Nueva".',
        })
      : h.ul.class('flex flex-col gap-1').children(
          units.map((unit) => {
            const admin = adminSummary(unit);
            const isSelected = model.selected === unit.slug;
            return h.li.key(unit.slug).children(
              h.button
                .attr('type', 'button')
                .attr('aria-current', isSelected ? 'true' : undefined)
                .class(
                  cn(
                    'flex w-full flex-col gap-1.5 rounded-lg border border-transparent p-3 text-left hover:bg-muted/60',
                    isSelected && 'border-primary/30 bg-primary/5'
                  )
                )
                .on('click', StageMessage.ClickedUnit({ slug: unit.slug }))
                .children(
                  h.span
                    .class('flex items-center justify-between gap-2')
                    .children(
                      h.span.class('truncate font-medium').children(unit.name),
                      h.span
                        .class(
                          cn(
                            'size-2 shrink-0 rounded-full',
                            unit.status === 'operating'
                              ? 'bg-success'
                              : 'bg-warning'
                          )
                        )
                        .attr(
                          'title',
                          unit.status === 'operating'
                            ? 'Operando'
                            : 'En preparación'
                        )
                    ),
                  ImmutableSlug(h, unit.slug),
                  ProgressBar(h, unit),
                  h.span.class('flex items-center gap-1.5 text-xs').children(
                    Icon(h, icons.UserRound, {
                      class: tw`size-3.5 text-muted-foreground`,
                    }),
                    h.span.class('truncate').children(admin.label),
                    admin.detail &&
                      Badge(h, { variant: admin.variant }).children(
                        admin.detail
                      )
                  )
                )
            );
          })
        )
  );
};

const Checklist = (h: H, unit: Unit) => {
  const missing = missingLegalFields(unit.legal);
  if (unit.status === 'operating')
    return h.div
      .class('flex flex-col gap-3 rounded-xl border bg-card p-4')
      .children(
        h.p
          .class('flex items-center gap-2 font-medium')
          .children(
            Icon(h, icons.CircleCheck, { class: tw`size-4 text-success` }),
            'Operando'
          ),
        h.p
          .class('text-sm text-muted-foreground')
          .children(
            `Desde el ${formatDate(unit.operatingSince ?? 0)}. Aviso vigente: v${unit.notices[0]?.version ?? 1}.`
          ),
        h.p
          .class('text-xs text-muted-foreground')
          .children(
            'Cada cambio en los datos legales publica una versión nueva.'
          )
      );
  return h.div
    .class('flex flex-col gap-3 rounded-xl border bg-card p-4')
    .children(
      h.p.class('font-medium').children('Para habilitar la operación'),
      h.ul.class('flex flex-col gap-2 text-sm').children(
        LEGAL_GROUPS.map((group) => {
          const groupMissing = group.fields.filter((name) =>
            missing.includes(name)
          );
          const done = groupMissing.length === 0;
          return h.li
            .key(group.key)
            .class('flex flex-col gap-1')
            .children(
              h.span.class('flex items-center gap-2').children(
                Icon(h, done ? icons.CircleCheck : icons.CircleAlert, {
                  class: cn('size-4', done ? 'text-success' : 'text-warning'),
                }),
                group.title
              ),
              !done &&
                h.span
                  .class('flex flex-wrap gap-1 pl-6')
                  .children(
                    groupMissing.map((name) =>
                      h.button
                        .key(name)
                        .attr('type', 'button')
                        .class(
                          'text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground'
                        )
                        .on('click', StageMessage.ClickedMissingField({ name }))
                        .children(LEGAL_LABELS[name])
                    )
                  )
            );
        })
      ),
      Button(h, { disabled: missing.length > 0, class: tw`w-full` })
        .on('click', StageMessage.ClickedEnable())
        .children('Habilitar operación'),
      h.p
        .class('text-xs text-muted-foreground')
        .children(
          missing.length > 0
            ? `Faltan ${missing.length} de ${TOTAL} datos.`
            : 'Publica la v1 del Aviso y activa Autorizaciones, Turnos e Ingresos.'
        )
    );
};

const Section = (
  h: H,
  options: {
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly action?: View.Input<StageMessage>;
  },
  ...children: View.Children<StageMessage, never>
) =>
  h.section
    .attr('id', options.id)
    .class('flex scroll-mt-24 flex-col gap-4')
    .children(
      h.div
        .class(
          'flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between'
        )
        .children(
          h.div.children(
            h.h2.class('text-lg font-semibold').children(options.title),
            h.p
              .class('text-sm text-muted-foreground')
              .children(options.description)
          ),
          options.action
        ),
      children
    );

const DetailPane = (h: H, model: StageModel, unit: Unit) =>
  h.div.class('flex flex-col gap-8 p-4 sm:p-6').children(
    h.button
      .attr('type', 'button')
      .class(
        'flex w-fit items-center gap-1 text-sm text-muted-foreground lg:hidden'
      )
      .on('click', StageMessage.ClickedBackToList())
      .children(Icon(h, icons.ArrowLeft, { class: tw`size-4` }), 'Unidades'),
    h.header
      .class('flex flex-col gap-2')
      .children(
        h.div
          .class('flex flex-wrap items-center gap-3')
          .children(
            h.h1
              .class('text-2xl font-semibold tracking-tight')
              .children(unit.name),
            UnitStatusBadge(h, unit)
          ),
        h.div
          .class('flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground')
          .children(
            ImmutableSlug(h, unit.slug),
            h.span.children(formatGroupingWord(unit.groupingWord)),
            h.span.children(`Creada el ${formatDate(unit.createdAt)}`)
          )
      ),
    h.div.class('grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]').children(
      h.div.class('flex min-w-0 flex-col gap-10').children(
        Section(
          h,
          {
            id: 'administradores',
            title: 'Administradores',
            description:
              'Invitar, reenviar, retirar y revocar. Solo Membresías de Administrador.',
            action: InviteAdminButton(h, 'Invitar'),
          },
          AdminList(h, unit)
        ),
        Section(
          h,
          {
            id: 'datos-legales',
            title: 'Datos legales',
            description:
              'Llenan el Aviso de privacidad y la Política de tratamiento. Solo los edita el Superadmin.',
          },
          h.form
            .class('flex flex-col gap-6')
            .on('submit', StageMessage.SubmittedLegal())
            .children(
              SaveHint(h, unit),
              LEGAL_GROUPS.map((group) =>
                h.fieldset
                  .key(group.key)
                  .class('flex flex-col gap-3 border-t pt-4')
                  .children(
                    h.legend
                      .class('float-left mb-1 text-sm font-semibold')
                      .children(group.title),
                    h.div
                      .class('clear-both')
                      .children(LegalGroupFields(h, model, group.key)),
                    group.key === 'aprobacion' && ContractHistory(h, unit)
                  )
              ),
              LegalActions(h, model, unit)
            )
        ),
        Section(
          h,
          {
            id: 'versiones',
            title: 'Versiones del Aviso',
            description:
              'Solo lectura. El Aviso y la Política comparten número.',
          },
          NoticeList(h, unit)
        )
      ),
      h.aside
        .class('order-first xl:order-none')
        .children(
          h.div.class('xl:sticky xl:top-24').children(Checklist(h, unit))
        )
    )
  );

const CreatePane = (h: H, model: StageModel) =>
  h.form
    .class('mx-auto flex w-full max-w-xl flex-col gap-6 p-4 sm:p-6')
    .on('submit', StageMessage.SubmittedCreate())
    .children(
      h.button
        .attr('type', 'button')
        .class(
          'flex w-fit items-center gap-1 text-sm text-muted-foreground lg:hidden'
        )
        .on('click', StageMessage.ClosedCreate())
        .children(Icon(h, icons.ArrowLeft, { class: tw`size-4` }), 'Unidades'),
      h.header.children(
        h.h1
          .class('text-2xl font-semibold tracking-tight')
          .children('Nueva Unidad residencial'),
        h.p
          .class('text-sm text-muted-foreground')
          .children(
            'Los datos legales se cargan después, en el detalle de la unidad.'
          )
      ),
      CreateUnitFields(h, model),
      h.div
        .class('flex justify-end gap-2')
        .children(
          Button(h, { variant: 'outline' })
            .on('click', StageMessage.ClosedCreate())
            .children('Cancelar'),
          Button(h, { type: 'submit' }).children('Crear e invitar')
        )
    );

export const VariantB = (
  h: H,
  model: StageModel,
  _options: { readonly mobile: boolean }
) => {
  const unit = selectedUnit(model);
  const hasDetail = model.creating || unit !== undefined;
  const right = model.creating
    ? CreatePane(h, model)
    : unit
      ? DetailPane(h, model, unit)
      : h.div.class('grid h-full place-items-center p-6').children(
          EmptyState(h, {
            icon: icons.Building2,
            title:
              model.units.length === 0
                ? 'Crea la primera Unidad residencial'
                : 'Elige una Unidad residencial',
            description:
              model.units.length === 0
                ? 'Nombre, slug, palabra de Agrupación y el primer Administrador.'
                : 'Su estado, sus datos legales, las versiones del Aviso y sus Administradores aparecen aquí.',
            action:
              model.units.length === 0
                ? [
                    Button(h)
                      .on('click', StageMessage.ClickedNewUnit())
                      .children(Icon(h, icons.Plus), 'Nueva unidad'),
                  ]
                : undefined,
          })
        );

  return h.div
    .class('flex min-h-dvh flex-col bg-background text-foreground')
    .children(
      h.header
        .class('sticky top-0 z-20 bg-navy text-navy-foreground')
        .children(
          h.div
            .class('flex items-center justify-between gap-4 px-4 py-3 sm:px-6')
            .children(
              BrandMark(h, { subtitle: 'Plataforma · Superadmin' }),
              PlatformUserMenu(h)
            )
        ),
      h.div
        .class('flex flex-1 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)]')
        .children(
          h.aside
            .class(
              cn(
                'w-full border-r bg-muted/20 pb-28 lg:sticky lg:top-[4.25rem] lg:block lg:h-[calc(100dvh-4.25rem)] lg:overflow-y-auto',
                hasDetail && 'hidden'
              )
            )
            .children(UnitListPane(h, model)),
          h.main
            .class(cn('min-w-0 flex-1 pb-28', !hasDetail && 'hidden lg:block'))
            .children(right)
        )
    );
};
