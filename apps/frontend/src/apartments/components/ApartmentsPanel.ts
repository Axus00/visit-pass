import { Predicate, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  Skeleton,
  cn,
  icons,
  menuClasses,
  tw,
} from '@repo/ui';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import { toastedMutation } from '#common/commands/Toasts';
import { DropdownMenu } from '#common/components/DropdownMenu';
import { FormDialog } from '#common/components/FormDialog';
import { EmptyState, PageHeader } from '#common/components/PageParts';
import {
  type Apartment,
  type MembershipSummary,
  formatApartmentLabel,
  formatApartmentRemoval,
  formatGroupingWord,
  formatUnitAccessError,
} from '#domain/UnitAccess';
import { MembershipList } from '#memberships/queries/MembershipList';
import * as Confect from '#session/services/Confect';

import { ApartmentFormDialog, SaveApartment } from './ApartmentFormDialog.ts';

const APARTMENT_WORDS = ['Apartamento', 'Apartamentos'] as const;
const RESIDENT_WORDS = ['Residente activo', 'Residentes activos'] as const;

const TILE_ACTIONS = [
  { value: 'edit', label: 'Editar', variant: 'default', icon: icons.Pencil },
  {
    value: 'remove',
    label: 'Eliminar',
    variant: 'destructive',
    icon: icons.Trash2,
  },
] as const;

const TILE_MENU_ITEMS = TILE_ACTIONS.map(({ value, label }) => ({
  value,
  label,
}));

const countOf = (count: number, singular: string, plural: string) =>
  count === 1 ? `1 ${singular}` : `${count} ${plural}`;

/** Groups Apartamentos by Agrupación in backend order, counting only active Residentes. */
const groupApartments = (
  apartments: ReadonlyArray<Apartment>,
  memberships: ReadonlyArray<MembershipSummary>,
  word: string | null
) => {
  const keyOf = (a: {
    readonly grouping: string | null;
    readonly number: string;
  }) => JSON.stringify([a.grouping, a.number]);

  const residents = new Map<string, number>();
  for (const { role, status, apartment } of memberships) {
    const isActiveResident =
      role === 'resident' &&
      status === 'active' &&
      Predicate.isNotNull(apartment);
    if (!isActiveResident) continue;

    const key = keyOf(apartment);
    residents.set(key, (residents.get(key) ?? 0) + 1);
  }

  const groups = new Map<string | null, Array<Apartment>>();
  for (const apartment of apartments) {
    const list = groups.get(apartment.grouping) ?? [];
    list.push(apartment);
    groups.set(apartment.grouping, list);
  }

  return [...groups].map(([grouping, list]) => {
    const items = list.map((apartment) => ({
      apartment,
      residentCount: residents.get(keyOf(apartment)) ?? 0,
    }));
    const title = Predicate.isNull(grouping)
      ? Predicate.isNull(word)
        ? 'Apartamentos'
        : 'Sin Agrupación'
      : Predicate.isNull(word)
        ? grouping
        : `${word} ${grouping}`;
    return {
      grouping,
      title,
      items,
      residentCount: items.reduce((sum, item) => sum + item.residentCount, 0),
    };
  });
};

type ApartmentGroup = ReturnType<typeof groupApartments>[number];

export const ApartmentsPanelMessage = UiSchema.TaggedEnum({
  OpenedApartmentForm: {
    apartment: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
    grouping: Schema.String,
  },
  ClosedApartmentForm: {},
  RequestedRemoveApartment: {
    apartment: ApartmentsShared.ApartmentsDocSchema,
  },
  RequestedCloseRemoval: {},
  SubmittedRemoval: {},
  SettledRemoval: {},
});

/** Deletes or deactivates an Apartamento and toasts the outcome. */
export class RemoveApartment extends Command.Service<RemoveApartment>()(
  'apartments/RemoveApartment',
  {
    args: { apartmentId: Id('apartments') },
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (args) => Confect.mutation(refs.public.apartments.remove, args),
      (_, removal) => formatApartmentRemoval(removal)
    )
  );
}

const ApartmentsPanelModel = Schema.Struct({
  form: Schema.Struct({
    open: Schema.Boolean,
    apartment: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
    grouping: Schema.String,
  }),
  removal: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
  removing: Schema.Boolean,
});
type ApartmentsPanelModel = typeof ApartmentsPanelModel.Type;

const ApartmentsPanelDef = Html.component({
  name: 'ApartmentsPanel',
  props: Schema.Struct({
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: ApartmentsPanelModel,
  message: ApartmentsPanelMessage,
  queries: {
    apartments: { query: ApartmentList, args: () => ({}) },
    memberships: { query: MembershipList, args: () => ({}) },
  },
});

const ActiveTile = ApartmentsPanelDef.fragment(
  (
    h,
    model: ApartmentsPanelModel,
    apartment: Apartment,
    label: string,
    residentCount: number
  ) => {
    const hasResidents = residentCount > 0;

    return DropdownMenu(h, {
      key: apartment._id,
      props: {
        popupClass: tw`min-w-40`,
        items: TILE_MENU_ITEMS,
        disabled: model.removing,
        align: 'start',
        sideOffset: 4,
      },
      onEmit: ({ value }) =>
        value === 'edit'
          ? ApartmentsPanelMessage.OpenedApartmentForm({
              apartment,
              grouping: apartment.grouping ?? '',
            })
          : ApartmentsPanelMessage.RequestedRemoveApartment({ apartment }),
      view: (menu) => {
        const trigger = menu
          .trigger({
            element: h.button
              .attrs({
                'data-slot': 'dropdown-menu-trigger',
                title: label,
                'aria-label': `${label}, ${countOf(residentCount, ...RESIDENT_WORDS)}`,
              })
              .class(
                cn(
                  'relative flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-center transition-colors outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-primary',
                  hasResidents
                    ? 'bg-card'
                    : 'border-dashed bg-muted/40 text-muted-foreground'
                )
              ),
          })
          .children(
            h
              .span(apartment.number)
              .class('max-w-full truncate text-sm font-semibold tabular-nums'),
            h
              .span(
                Icon(h, icons.Users, { class: tw`size-3` }),
                String(residentCount),
                Icon(h, icons.Ellipsis, {
                  class: tw`absolute right-1 bottom-1 size-3.5 text-muted-foreground`,
                })
              )
              .class(
                cn(
                  'flex items-center gap-1 text-xs',
                  hasResidents ? 'text-primary' : 'text-muted-foreground'
                )
              )
          );

        const popup =
          menu.shown &&
          menu.positioner(h.div).children(
            menu.popup(h.div).children(
              h
                .div(
                  TILE_ACTIONS.map(({ value, variant, icon, label }) =>
                    menu
                      .item({
                        element: h.div
                          .attrs({
                            'data-slot': 'dropdown-menu-item',
                            'data-variant': variant,
                          })
                          .class(menuClasses.item),
                        value,
                      })
                      .children(Icon(h, icon), ` ${label}`)
                  )
                )
                .attrs({ role: 'group', 'data-slot': 'dropdown-menu-group' })
            )
          );

        return h.div(trigger, popup).class('contents');
      },
    });
  }
);

const GroupCard = ApartmentsPanelDef.fragment(
  (
    h,
    model: ApartmentsPanelModel,
    { grouping, title, items, residentCount }: ApartmentGroup,
    word: string | null
  ) => {
    const canAddToGroup =
      Predicate.isNotNull(grouping) && Predicate.isNotNull(word);

    const header = CardHeader(h).children(
      CardTitle(h, { class: tw`text-lg wrap-anywhere` }).children(title),
      CardDescription(h).children(
        `${countOf(items.length, ...APARTMENT_WORDS)} · ${countOf(residentCount, ...RESIDENT_WORDS)}`
      ),
      canAddToGroup &&
        CardAction(h).children(
          Button(h, { variant: 'outline', size: 'sm' })
            .attr('aria-label', `Agregar a ${title}`)
            .on(
              'click',
              ApartmentsPanelMessage.OpenedApartmentForm({
                apartment: null,
                grouping,
              })
            )
            .children(
              Icon(h, icons.Plus),
              h.span('Agregar', h.span(` a ${title}`).class('hidden sm:inline'))
            )
        )
    );

    const tiles = items.map(({ apartment, residentCount: count }) => {
      const label = formatApartmentLabel(apartment, h.props.groupingWord);
      const tile = Predicate.isNotUndefined(apartment.deactivatedAt)
        ? h
            .div(
              h
                .span(apartment.number)
                .attr('title', label)
                .class('max-w-full truncate font-semibold tabular-nums'),
              h.span('Desactivado').class('text-xs wrap-anywhere')
            )
            .class(
              'flex h-full flex-col items-center justify-center gap-1 rounded-lg border bg-muted px-1 py-2.5 text-muted-foreground'
            )
        : ActiveTile(h, model, apartment, label, count);
      return h.li(tile).key(apartment._id).class('min-w-0');
    });

    return Card(h)
      .attr('data-size', 'default')
      .children(
        header,
        CardContent(h).children(
          h
            .ul(tiles)
            .attr('aria-label', title)
            .class('grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8')
        )
      );
  }
);

/** The Administrador's Apartamentos: totals, Agrupación cards, tiles, and dialogs. */
export const ApartmentsPanelNoDeps = ApartmentsPanelDef.make({
  init: () => ({
    form: { open: false, apartment: null, grouping: '' },
    removal: null,
    removing: false,
  }),
  update: {
    OpenedApartmentForm: ($, { apartment, grouping }) =>
      $.evolve({ form: { open: true, apartment, grouping } }),
    ClosedApartmentForm: ($) =>
      $.evolve({ form: { ...$.model.form, open: false } }),
    RequestedRemoveApartment: ($, { apartment }) =>
      $.evolve({ removal: apartment }),
    RequestedCloseRemoval: ($) => $.evolve({ removal: null }),
    SubmittedRemoval: ($) => {
      const { removing, removal } = $.model;
      const cannotRemove = removing || Predicate.isNull(removal);
      if (cannotRemove) return $.model;
      return $.evolve({ removing: true }).run(
        RemoveApartment.make({ apartmentId: removal._id }).pipe(
          Command.as(ApartmentsPanelMessage.SettledRemoval())
        )
      );
    },
    SettledRemoval: ($) => $.evolve({ removing: false, removal: null }),
  },
  view: (h, model) => {
    const { groupingWord, mobile } = h.props;
    const apartments = Confect.currentResult(h.queries.apartments);
    const memberships = Confect.currentResult(h.queries.memberships);
    const { removal } = model;

    const failed = [apartments, memberships].find(
      (result) => result?._tag === 'Failure'
    );
    if (Predicate.isNotUndefined(failed))
      return h
        .p(formatUnitAccessError(failed.failure))
        .class('text-sm text-destructive')
        .attr('role', 'alert');

    const loaded =
      apartments?._tag === 'Success' && memberships?._tag === 'Success';
    if (!loaded)
      return h
        .div(Skeleton(h, { class: tw`h-40` }), Skeleton(h, { class: tw`h-40` }))
        .class('flex flex-col gap-4');

    const apartmentRows = apartments.success;
    const word = Predicate.isNull(groupingWord)
      ? null
      : formatGroupingWord(groupingWord);
    const grouped = groupApartments(apartmentRows, memberships.success, word);
    const totalResidents = grouped.reduce(
      (sum, group) => sum + group.residentCount,
      0
    );
    const groupCount = grouped.filter(({ grouping }) =>
      Predicate.isNotNull(grouping)
    ).length;
    const isEmpty = apartmentRows.length === 0;
    const pluralWord = Predicate.isNull(word)
      ? 'Agrupaciones'
      : word === 'Interior'
        ? 'Interiores'
        : `${word}s`;
    const addButton = Button(h)
      .on(
        'click',
        ApartmentsPanelMessage.OpenedApartmentForm({
          apartment: null,
          grouping: '',
        })
      )
      .children(Icon(h, icons.Plus), 'Agregar Apartamento');

    const content = isEmpty
      ? EmptyState(h, {
          icon: icons.Building2,
          title: 'Aún no hay Apartamentos',
          description:
            'Agrega el primer Apartamento para poder invitar a sus Residentes.',
          action: [addButton],
        })
      : h
          .div(
            groupCount > 0 &&
              h
                .p(
                  [
                    countOf(groupCount, word ?? 'Agrupación', pluralWord),
                    countOf(apartmentRows.length, ...APARTMENT_WORDS),
                    countOf(totalResidents, ...RESIDENT_WORDS),
                  ].join(' · ')
                )
                .class('text-sm text-muted-foreground'),
            grouped.map((group) => GroupCard(h, model, group, word))
          )
          .class('flex flex-col gap-4');

    return h
      .div(
        PageHeader(h, {
          eyebrow: 'Unidad residencial',
          title: 'Apartamentos',
          description: [
            'Vincula Residentes desde Membresías. Selecciona un Apartamento para editarlo o eliminarlo.',
          ],
          actions: isEmpty ? undefined : [addButton],
        }),
        content,
        ApartmentFormDialog(h, {
          key: JSON.stringify([
            groupingWord,
            model.form.grouping,
            model.form.apartment,
          ]),
          props: {
            open: model.form.open,
            apartment: model.form.apartment,
            defaultGrouping: model.form.grouping,
            groupingWord,
            mobile,
          },
          onEmit: () => ApartmentsPanelMessage.ClosedApartmentForm(),
        }),
        FormDialog(h, {
          key: 'removal',
          open: Predicate.isNotNull(removal),
          mobile,
          title: 'Eliminar Apartamento',
          description: Predicate.isNull(removal)
            ? ''
            : `Vas a eliminar ${formatApartmentLabel(removal, groupingWord)}. Si ya tuvo Membresías, se desactivará y no podrás elegirlo al invitar.`,
          onClose: ApartmentsPanelMessage.RequestedCloseRemoval(),
          onSubmit: ApartmentsPanelMessage.SubmittedRemoval(),
          body: [],
          pending: model.removing,
          destructive: true,
          submitLabel: 'Eliminar',
        })
      )
      .class('contents');
  },
});

/** The Apartamentos section with its queries and Commands. */
export const ApartmentsPanel = ApartmentsPanelNoDeps.pipe(
  Component.provide([
    RemoveApartment.layer,
    SaveApartment.layer,
    ApartmentList.layer,
    MembershipList.layer,
  ])
);
