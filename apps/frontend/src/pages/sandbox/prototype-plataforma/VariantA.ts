/*
 * PROTOTYPE, throwaway (#47). Variant A, "Consola con pestañas": the
 * Administrador's `/app` frame (sidebar, sticky header) with a table of units.
 * The detail is a page with a callout of what is missing and three tabs:
 * Datos legales, Versiones del Aviso and Administradores. Nueva unidad is a
 * dialog.
 */
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Tabs } from 'effect/ui/kit';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  cn,
  icons,
  tabsClasses,
  tw,
} from '@repo/ui';

import { EmptyState, PageHeader, StatCard } from '#common/components/PageParts';
import { BrandMark } from '#shell/components/Brand';

import {
  LEGAL_GROUPS,
  StageMessage,
  type StageModel,
  type Unit,
  adminSummary,
  formatDate,
  formatGroupingWord,
  isInvitationExpired,
  missingLegalFields,
  selectedUnit,
} from './model.ts';
import {
  AdminList,
  ContractHistory,
  ImmutableSlug,
  InviteAdminButton,
  LegalActions,
  LegalGroupFields,
  MissingChips,
  NoticeList,
  PlatformUserMenu,
  SaveHint,
  UnitStatusBadge,
} from './parts.ts';

type H = Html.H<StageMessage>;

const cls = {
  aside: tw`fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar text-sidebar-foreground lg:flex`,
  navItem: tw`relative flex h-11 items-center gap-3 rounded-lg bg-sidebar-accent px-3 text-sm font-medium text-sidebar-primary before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-sidebar-primary`,
  header: tw`sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md`,
  headerInner: tw`mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6`,
  main: tw`mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6 lg:pt-8`,
  th: tw`px-4 py-3 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase`,
  td: tw`px-4 py-3 align-middle`,
  tab: cn(tabsClasses.tab, 'h-9 flex-none px-3'),
  panel: cn(
    tabsClasses.panel,
    'flex flex-col gap-6 pt-4 data-ending-style:hidden'
  ),
};

const NewUnitButton = (h: H) =>
  Button(h)
    .on('click', StageMessage.ClickedNewUnit())
    .children(Icon(h, icons.Plus), 'Nueva unidad');

const Frame = (
  h: H,
  unit: Unit | undefined,
  content: View.Children<StageMessage, never>
) => {
  const crumbs = [
    h.span
      .class(
        cn(unit ? 'hidden text-muted-foreground sm:inline' : 'font-semibold')
      )
      .children('Unidades residenciales'),
    unit &&
      h.span.class('hidden text-muted-foreground sm:inline').children('/'),
    unit && h.span.class('truncate font-semibold').children(unit.name),
  ];
  return h.div
    .class('flex min-h-dvh flex-col bg-background text-foreground')
    .children(
      h.aside.class(cls.aside).children(
        h.div.class('px-5 pt-6 pb-8').children(
          BrandMark(h, {
            class: tw`text-sidebar-accent-foreground`,
            subtitle: 'Plataforma',
          })
        ),
        h.nav
          .class('flex flex-col gap-1 px-3')
          .attr('aria-label', 'Plataforma')
          .children(
            h.button
              .attr('type', 'button')
              .class(cls.navItem)
              .on('click', StageMessage.ClickedBackToList())
              .children(
                Icon(h, icons.Building2, { class: tw`size-5` }),
                'Unidades residenciales'
              )
          ),
        h.p
          .class('mt-auto p-5 text-xs text-sidebar-foreground/70')
          .children(
            'Superadmin. No ves Visitantes, Visitas ni Membresías de Residentes y Porteros.'
          )
      ),
      h.div
        .class('flex min-w-0 flex-1 flex-col lg:pl-64')
        .children(
          h.header
            .class(cls.header)
            .children(
              h.div
                .class(cls.headerInner)
                .children(
                  h.span
                    .class(
                      'grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground lg:hidden'
                    )
                    .children(
                      Icon(h, icons.ShieldCheck, { class: tw`size-5` })
                    ),
                  h.nav
                    .attr('aria-label', 'Ruta')
                    .class('flex min-w-0 flex-1 items-center gap-2 text-sm')
                    .children(crumbs),
                  PlatformUserMenu(h)
                )
            ),
          h.main.class(cls.main).children(content)
        )
    );
};

const UnitTable = (h: H, units: ReadonlyArray<Unit>) =>
  Card(h, { class: tw`gap-0 py-0` }).children(
    h.table.class('hidden w-full text-sm md:table').children(
      h.thead
        .class('border-b bg-muted/40')
        .children(
          h.tr.children(
            h.th.class(cls.th).children('Unidad residencial'),
            h.th.class(cls.th).children('Estado'),
            h.th.class(cls.th).children('Administrador'),
            h.th.class(cls.th).children('Creada')
          )
        ),
      h.tbody.class('divide-y').children(
        units.map((unit) => {
          const admin = adminSummary(unit);
          return h.tr
            .key(unit.slug)
            .class('relative hover:bg-muted/50')
            .children(
              h.td.class(cls.td).children(
                h.button
                  .attr('type', 'button')
                  .class(
                    'flex flex-col items-start text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring'
                  )
                  .on('click', StageMessage.ClickedUnit({ slug: unit.slug }))
                  .children(unit.name),
                ImmutableSlug(h, unit.slug)
              ),
              h.td
                .class(cls.td)
                .children(UnitStatusBadge(h, unit, { withMissing: true })),
              h.td
                .class(cls.td)
                .children(
                  h.div
                    .class('flex flex-col gap-1')
                    .children(
                      h.span.class('truncate').children(admin.label),
                      admin.detail &&
                        Badge(h, { variant: admin.variant }).children(
                          admin.detail
                        )
                    )
                ),
              h.td
                .class(cn(cls.td, 'text-muted-foreground'))
                .children(formatDate(unit.createdAt))
            );
        })
      )
    ),
    h.ul.class('divide-y md:hidden').children(
      units.map((unit) => {
        const admin = adminSummary(unit);
        return h.li
          .key(unit.slug)
          .class('relative flex flex-col gap-2 p-4')
          .children(
            h.button
              .attr('type', 'button')
              .class(
                'text-left font-medium outline-none after:absolute after:inset-0'
              )
              .on('click', StageMessage.ClickedUnit({ slug: unit.slug }))
              .children(unit.name),
            ImmutableSlug(h, unit.slug),
            h.div
              .class('flex flex-wrap gap-2')
              .children(
                UnitStatusBadge(h, unit, { withMissing: true }),
                Badge(h, { variant: admin.variant }).children(
                  admin.detail ?? admin.label
                )
              )
          );
      })
    )
  );

const ListView = (h: H, model: StageModel) => {
  const preparing = model.units.filter(({ status }) => status === 'preparing');
  const header = PageHeader(h, {
    eyebrow: 'Plataforma',
    title: 'Unidades residenciales',
    description: [
      'Crea cada unidad con su primer Administrador, carga sus datos legales y habilítala para operar.',
    ],
    actions: [NewUnitButton(h)],
  });
  if (model.units.length === 0)
    return [
      header,
      EmptyState(h, {
        icon: icons.Building2,
        title: 'Aún no hay Unidades residenciales',
        description:
          'Crea la primera: nombre, slug, palabra de Agrupación y el correo de su primer Administrador.',
        action: [NewUnitButton(h)],
      }),
    ];
  return [
    header,
    h.div.class('grid grid-cols-3 gap-3').children(
      StatCard(h, {
        label: 'Unidades',
        value: model.units.length,
        icon: icons.Building2,
      }),
      StatCard(h, {
        label: 'En preparación',
        value: preparing.length,
        icon: icons.ListChecks,
      }),
      StatCard(h, {
        label: 'Operando',
        value: model.units.length - preparing.length,
        icon: icons.CircleCheck,
        tone: 'navy',
      })
    ),
    UnitTable(h, model.units),
  ];
};

const Callouts = (h: H, unit: Unit) => {
  const missing = missingLegalFields(unit.legal);
  const expired = unit.administrators.filter(isInvitationExpired);
  const enable =
    unit.status === 'preparing' &&
    (missing.length > 0
      ? h.div
          .class(
            'flex flex-col gap-3 rounded-xl border border-warning/50 bg-warning/10 p-4'
          )
          .children(
            h.p
              .class('flex items-center gap-2 font-medium')
              .children(
                Icon(h, icons.ListChecks, { class: tw`size-4` }),
                `Faltan ${missing.length} datos legales para habilitar la operación`
              ),
            MissingChips(h, unit)
          )
      : h.div
          .class(
            'flex flex-col gap-3 rounded-xl border border-success/40 bg-success/10 p-4 sm:flex-row sm:items-center'
          )
          .children(
            h.p
              .class('flex flex-1 items-center gap-2 font-medium')
              .children(
                Icon(h, icons.CircleCheck, { class: tw`size-4 text-success` }),
                'Los datos legales están completos. Revisa el Aviso y habilita la operación.'
              ),
            Button(h)
              .on('click', StageMessage.ClickedEnable())
              .children('Habilitar operación')
          ));
  const invitations = expired.map((admin) =>
    h.div
      .key(admin.id)
      .class(
        'flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center'
      )
      .children(
        h.p
          .class('flex flex-1 items-center gap-2 text-sm')
          .children(
            Icon(h, icons.MailQuestion, { class: tw`size-4 text-destructive` }),
            `La Invitación de ${admin.email} venció el ${formatDate(admin.invitedAt + 30 * 86_400_000)}.`
          ),
        Button(h, { variant: 'outline', size: 'sm' })
          .on('click', StageMessage.ClickedResendAdmin({ id: admin.id }))
          .children(Icon(h, icons.Send), 'Reenviar')
      )
  );
  return [enable, ...invitations];
};

const DetailView = (h: H, model: StageModel, unit: Unit) => {
  const missing = missingLegalFields(unit.legal);
  const activeAdmins = unit.administrators.filter(
    ({ status }) => status !== 'revoked'
  ).length;
  const hasAdminIssue = unit.administrators.some(isInvitationExpired);
  const enableButton =
    unit.status === 'preparing'
      ? Button(h, { disabled: missing.length > 0 })
          .attr(
            'title',
            missing.length > 0
              ? `Faltan ${missing.length} datos legales`
              : undefined
          )
          .on('click', StageMessage.ClickedEnable())
          .children(Icon(h, icons.CircleCheck), 'Habilitar operación')
      : h.p
          .class('text-sm text-muted-foreground')
          .children(
            `Operando desde el ${formatDate(unit.operatingSince ?? 0)}`
          );

  const header = h.header
    .class('flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between')
    .children(
      h.div.class('flex min-w-0 flex-col gap-2').children(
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
        h.div
          .class('flex flex-wrap items-center gap-3')
          .children(
            h.h1
              .class('text-2xl font-semibold tracking-tight sm:text-3xl')
              .children(unit.name),
            UnitStatusBadge(h, unit)
          ),
        h.div
          .class(
            'flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground'
          )
          .children(
            ImmutableSlug(h, unit.slug),
            h.span.children(formatGroupingWord(unit.groupingWord)),
            h.span.children(`Creada el ${formatDate(unit.createdAt)}`),
            h.span.children(`${unit.apartments} Apartamentos`)
          )
      ),
      enableButton
    );

  const tabLabel = (label: string, count?: number, alert?: boolean) => [
    label,
    count !== undefined &&
      h.span
        .class(
          cn(
            'rounded-full px-1.5 text-xs tabular-nums',
            alert === true
              ? 'bg-destructive/15 text-destructive'
              : 'bg-muted text-muted-foreground'
          )
        )
        .children(String(count)),
  ];

  return [
    header,
    ...Callouts(h, unit),
    Tabs(h, {
      props: {
        value: model.section,
        tabs: [{ value: 'legal' }, { value: 'versions' }, { value: 'admins' }],
      },
      onEmit: {
        Selected: ({ value }) => StageMessage.SelectedSection({ value }),
      },
      view: (tabs) =>
        tabs.root(h.div.class('flex flex-col gap-2')).children(
          tabs
            .list(
              h.div
                .attrs({ 'data-variant': 'line', 'aria-label': 'Secciones' })
                .class(
                  cn(
                    tabsClasses.list,
                    tabsClasses.listLine,
                    'w-full justify-start overflow-x-auto border-b'
                  )
                )
            )
            .children(
              tabs
                .tab({ element: h.button.class(cls.tab), value: 'legal' })
                .children(
                  tabLabel(
                    'Datos legales',
                    unit.status === 'preparing' ? missing.length : undefined,
                    missing.length > 0
                  )
                ),
              tabs
                .tab({ element: h.button.class(cls.tab), value: 'versions' })
                .children(tabLabel('Versiones del Aviso', unit.notices.length)),
              tabs
                .tab({ element: h.button.class(cls.tab), value: 'admins' })
                .children(
                  tabLabel('Administradores', activeAdmins, hasAdminIssue)
                )
            ),
          tabs
            .panel({ element: h.div.class(cls.panel), value: 'legal' })
            ?.children(
              h.form
                .class('flex flex-col gap-4')
                .on('submit', StageMessage.SubmittedLegal())
                .children(
                  SaveHint(h, unit),
                  LEGAL_GROUPS.map((group) =>
                    Card(h)
                      .key(group.key)
                      .children(
                        CardHeader(h).children(
                          CardTitle(h).children(group.title),
                          CardDescription(h).children(group.description)
                        ),
                        CardContent(h).children(
                          LegalGroupFields(h, model, group.key),
                          group.key === 'aprobacion' &&
                            h.div
                              .class('mt-4')
                              .children(ContractHistory(h, unit))
                        )
                      )
                  ),
                  h.div
                    .class(
                      'sticky bottom-0 -mx-4 border-t bg-background/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border'
                    )
                    .children(LegalActions(h, model, unit))
                )
            ),
          tabs
            .panel({ element: h.div.class(cls.panel), value: 'versions' })
            ?.children(
              h.p
                .class('text-sm text-muted-foreground')
                .children(
                  'Cada versión es inmutable. El Aviso de privacidad y la Política de tratamiento comparten número, y cada Visita guarda la versión vigente en su Ingreso.'
                ),
              NoticeList(h, unit)
            ),
          tabs
            .panel({ element: h.div.class(cls.panel), value: 'admins' })
            ?.children(
              h.div
                .class(
                  'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
                )
                .children(
                  h.p
                    .class('max-w-xl text-sm text-muted-foreground')
                    .children(
                      'Solo Membresías de Administrador. Los Residentes y Porteros los gestiona el Administrador de la unidad.'
                    ),
                  InviteAdminButton(h)
                ),
              AdminList(h, unit)
            )
        ),
    }),
  ];
};

export const VariantA = (
  h: H,
  model: StageModel,
  _options: { readonly mobile: boolean }
) => {
  const unit = selectedUnit(model);
  return Frame(h, unit, unit ? DetailView(h, model, unit) : ListView(h, model));
};
