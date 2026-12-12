import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Menu, Toaster } from 'effect/ui/kit';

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
} from '@repo/ui';

import { failureToast, showToast } from '#memberships/commands/Toasts';
import { FormDialog } from '#memberships/components/FormDialog';
import { EmptyState, PageHeader } from '#memberships/components/PageParts';
import {
  type Apartment,
  type MembershipSummary,
  formatApartmentLabel,
  formatApartmentRemoval,
  formatGroupingWord,
  formatUnitAccessError,
} from '#memberships/domain/UnitAccess';
import { MembershipList } from '#memberships/queries/MembershipList';
import * as Confect from '#session/services/Confect';

import { ApartmentList } from '../queries/ApartmentList.ts';
import { ApartmentFormDialog, SaveApartment } from './ApartmentFormDialog.ts';

const countOf = (count: number, singular: string, plural: string) =>
  count === 1 ? `1 ${singular}` : `${count} ${plural}`;

const APARTMENT_WORDS = ['Apartamento', 'Apartamentos'] as const;
const RESIDENT_WORDS = ['Residente activo', 'Residentes activos'] as const;

// -*******************************************************************************-
// Tile
// -*******************************************************************************-

const EDIT_ITEM = 'edit';
const REMOVE_ITEM = 'remove';
const TILE_MENU_ITEMS = [
  { value: EDIT_ITEM, label: 'Editar' },
  { value: REMOVE_ITEM, label: 'Eliminar' },
];

const ApartmentTileMessage = UiSchema.TaggedEnum({
  RequestedOpenTileMenu: {},
  RequestedCloseTileMenu: {},
  PickedTileMenuItem: { value: Schema.String },
});

/** Asks the panel to edit or remove this Apartamento. */
export const ApartmentTileEvents = UiSchema.TaggedEnum({
  RequestedEdit: {},
  RequestedRemoval: {},
});

/**
 * An active Apartamento: its number and active Residentes, a button that
 * opens "Editar" and "Eliminar". The React `ApartmentTile` dropdown.
 */
const ApartmentTile = Html.component({
  name: 'ApartmentTile',
  props: Schema.Struct({
    number: Schema.String,
    /** "Torre 1 · Apto 101". */
    label: Schema.String,
    residentCount: Schema.Finite,
    disabled: Schema.Boolean,
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: ApartmentTileMessage,
  events: ApartmentTileEvents,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpenTileMenu: ($) => $.evolve({ open: true }),
    RequestedCloseTileMenu: ($) => $.evolve({ open: false }),
    PickedTileMenuItem: ($, { value }) => {
      const closed = $.evolve({ open: false });
      if (value === EDIT_ITEM)
        return closed.emit(ApartmentTileEvents.RequestedEdit());
      if (value === REMOVE_ITEM)
        return closed.emit(ApartmentTileEvents.RequestedRemoval());
      return closed;
    },
  },
  view: (h, model) => {
    const { number, label, residentCount, disabled } = h.props;
    const hasResidents = residentCount > 0;

    return Menu(h, {
      props: {
        open: model.open,
        items: TILE_MENU_ITEMS,
        disabled,
        align: 'start',
        sideOffset: 4,
      },
      onEmit: {
        RequestedOpen: () => ApartmentTileMessage.RequestedOpenTileMenu(),
        RequestedClose: () => ApartmentTileMessage.RequestedCloseTileMenu(),
        Picked: ({ value }) =>
          ApartmentTileMessage.PickedTileMenuItem({ value }),
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: (menu) => {
        const item = (
          value: string,
          variant: 'default' | 'destructive',
          icon: Icon,
          text: string
        ) =>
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
            .children(Icon(h, icon), ` ${text}`);

        return h.div.class('contents').children(
          menu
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
              h.span
                .class('max-w-full truncate text-sm font-semibold tabular-nums')
                .children(number),
              h.span
                .class(
                  cn(
                    'flex items-center gap-1 text-xs',
                    hasResidents ? 'text-primary' : 'text-muted-foreground'
                  )
                )
                .children(
                  Icon(h, icons.Users, { class: 'size-3' }),
                  String(residentCount),
                  Icon(h, icons.Ellipsis, {
                    class:
                      'absolute right-1 bottom-1 size-3.5 text-muted-foreground',
                  })
                )
            ),
          menu.open || menu.mounted
            ? menu
                .positioner(
                  h.div.class(
                    cn(
                      menuClasses.positioner,
                      'm-0 overflow-visible border-0 bg-transparent p-0'
                    )
                  )
                )
                .children(
                  menu
                    .popup(
                      h.div
                        .attr('data-slot', 'dropdown-menu-content')
                        .class(cn(menuClasses.popup, 'min-w-40'))
                    )
                    .children(
                      h.div
                        .attrs({
                          role: 'group',
                          'data-slot': 'dropdown-menu-group',
                        })
                        .children(
                          item(EDIT_ITEM, 'default', icons.Pencil, 'Editar'),
                          item(
                            REMOVE_ITEM,
                            'destructive',
                            icons.Trash2,
                            'Eliminar'
                          )
                        )
                    )
                )
            : null
        );
      },
    });
  },
});

/** A deactivated Apartamento: kept for its history, offering no actions. */
const DeactivatedApartmentTile = <M>(
  h: Html.H<M>,
  options: { readonly number: string; readonly label: string }
) =>
  h.div
    .class(
      'flex h-full flex-col items-center justify-center gap-1 rounded-lg border bg-muted px-1 py-2.5 text-muted-foreground'
    )
    .children(
      h.span
        .attr('title', options.label)
        .class('max-w-full truncate font-semibold tabular-nums')
        .children(options.number),
      h.span.class('text-xs wrap-anywhere').children('Desactivado')
    );

// -*******************************************************************************-
// Panel
// -*******************************************************************************-

export const ApartmentsPanelMessage = UiSchema.TaggedEnum({
  ClickedAddApartment: {},
  ClickedAddToGroup: { grouping: Schema.String },
  RequestedEditApartment: { apartment: ApartmentsShared.ApartmentsDocSchema },
  ClosedApartmentForm: {},
  RequestedRemoveApartment: {
    apartment: ApartmentsShared.ApartmentsDocSchema,
  },
  RequestedCloseRemoval: {},
  SubmittedRemoval: {},
  SettledRemoval: {},
});

/**
 * Deletes an Apartamento no Membresía ever referenced, or deactivates it,
 * and toasts which one happened or the typed refusal.
 */
export class RemoveApartment extends Command.Service<RemoveApartment>()(
  'apartments/RemoveApartment',
  {
    args: { apartmentId: Id('apartments') },
    success: ApartmentsPanelMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ apartmentId }) =>
        Confect.mutation(refs.public.apartments.remove, { apartmentId }).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: (removal) => ({
              type: 'success' as const,
              title: formatApartmentRemoval(removal),
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(ApartmentsPanelMessage.SettledRemoval()),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/** One Agrupación's card: its Apartamentos and how many active Residentes live there. */
interface ApartmentGroup {
  readonly grouping: string | null;
  readonly title: string;
  readonly items: ReadonlyArray<Apartment>;
  readonly counts: ReadonlyMap<string, number> | undefined;
  readonly residentCount: number;
}

/**
 * The unit's Apartamentos by Agrupación, in the order the backend lists
 * them. A unit's Agrupación and number together identify one Apartamento,
 * so equal numbers in different Agrupaciones count apart. Only active
 * Residentes count.
 */
const groupApartments = (
  apartments: ReadonlyArray<Apartment>,
  memberships: ReadonlyArray<MembershipSummary>,
  word: string | null
): ReadonlyArray<ApartmentGroup> => {
  const residentCounts = new Map<string | null, Map<string, number>>();
  for (const { role, status, apartment } of memberships) {
    const isActiveResident =
      role === 'resident' &&
      status === 'active' &&
      Predicate.isNotNull(apartment);
    if (!isActiveResident) continue;

    const { grouping, number } = apartment;
    const counts = residentCounts.get(grouping) ?? new Map<string, number>();
    counts.set(number, (counts.get(number) ?? 0) + 1);
    residentCounts.set(grouping, counts);
  }

  const groups = new Map<string | null, Array<Apartment>>();
  for (const apartment of apartments) {
    const group = groups.get(apartment.grouping) ?? [];
    group.push(apartment);
    groups.set(apartment.grouping, group);
  }

  return [...groups].map(([grouping, items]) => {
    const counts = residentCounts.get(grouping);
    const residentCount = items.reduce(
      (total, item) => total + (counts?.get(item.number) ?? 0),
      0
    );
    const title = Predicate.isNull(grouping)
      ? Predicate.isNull(word)
        ? 'Apartamentos'
        : 'Sin Agrupación'
      : Predicate.isNull(word)
        ? grouping
        : `${word} ${grouping}`;
    return { grouping, title, items, counts, residentCount };
  });
};

/** "Torres", "Interiores", or "Agrupaciones" for a unit without a word. */
const pluralOf = (word: string | null) =>
  Predicate.isNull(word)
    ? 'Agrupaciones'
    : word === 'Interior'
      ? 'Interiores'
      : `${word}s`;

/**
 * The Administrador's Apartamentos, the React `ApartmentsPanel`: the unit's
 * totals, one card per Agrupación with its Apartamentos as tiles, and the
 * deactivated ones kept for their history. "Agregar Apartamento" and each
 * card's "Agregar a …" open the form, the latter with its Agrupación
 * filled in. A tile's menu edits the Apartamento or removes it after a
 * confirmation; while the removal runs, the tiles and the dialog's buttons
 * are disabled and Ctrl+Enter does nothing.
 */
export const ApartmentsPanelNoDeps = Html.component({
  name: 'ApartmentsPanel',
  props: Schema.Struct({
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({
    form: Schema.NullOr(
      Schema.Struct({
        apartment: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
        grouping: Schema.String,
      })
    ),
    removal: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
    removing: Schema.Boolean,
  }),
  message: ApartmentsPanelMessage,
  queries: {
    apartments: { query: ApartmentList, args: () => ({}) },
    memberships: { query: MembershipList, args: () => ({}) },
  },
}).make({
  init: () => ({ form: null, removal: null, removing: false }),
  update: {
    ClickedAddApartment: ($) =>
      $.evolve({ form: { apartment: null, grouping: '' } }),
    ClickedAddToGroup: ($, { grouping }) =>
      $.evolve({ form: { apartment: null, grouping } }),
    RequestedEditApartment: ($, { apartment }) =>
      $.evolve({ form: { apartment, grouping: apartment.grouping ?? '' } }),
    ClosedApartmentForm: ($) => $.evolve({ form: null }),
    RequestedRemoveApartment: ($, { apartment }) =>
      $.evolve({ removal: apartment }),
    RequestedCloseRemoval: ($) => $.evolve({ removal: null }),
    SubmittedRemoval: ($) => {
      const { removal } = $.model;
      // Ctrl/Cmd+Enter reaches here even while the submit button is disabled.
      if ($.model.removing || Predicate.isNull(removal)) return $.model;

      return $.evolve({ removing: true }).run(
        RemoveApartment.make({ apartmentId: removal._id })
      );
    },
    SettledRemoval: ($) => $.evolve({ removing: false, removal: null }),
  },
  view: (h, model) => {
    const { groupingWord, mobile } = h.props;
    const { apartments, memberships } = h.queries;
    const { removal } = model;

    const typedFailure =
      AsyncResult.isSuccess(apartments) && Result.isFailure(apartments.value)
        ? apartments.value.failure
        : AsyncResult.isSuccess(memberships) &&
            Result.isFailure(memberships.value)
          ? memberships.value.failure
          : null;
    if (Predicate.isNotNull(typedFailure))
      return h.p
        .class('text-sm text-destructive')
        .attr('role', 'alert')
        .children(formatUnitAccessError(typedFailure));

    const isReady =
      AsyncResult.isSuccess(apartments) &&
      Result.isSuccess(apartments.value) &&
      AsyncResult.isSuccess(memberships) &&
      Result.isSuccess(memberships.value);
    if (!isReady)
      return h.div
        .class('flex flex-col gap-4')
        .children(
          Skeleton(h, { class: 'h-40' }),
          Skeleton(h, { class: 'h-40' })
        );

    const removalDialog = FormDialog(h, {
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
      actions: [
        Button(h, { variant: 'outline', disabled: model.removing })
          .on('click', ApartmentsPanelMessage.RequestedCloseRemoval())
          .children('Cancelar'),
        Button(h, {
          type: 'submit',
          variant: 'destructive',
          disabled: model.removing,
        }).children('Eliminar'),
      ],
    });

    const formDialog = Predicate.isNull(model.form)
      ? null
      : ApartmentFormDialog(h, {
          key: `form:${model.form.apartment?._id ?? 'new'}:${model.form.grouping}`,
          props: {
            apartment: model.form.apartment,
            defaultGrouping: model.form.grouping,
            groupingWord,
            mobile,
          },
          onEmit: {
            Closed: () => ApartmentsPanelMessage.ClosedApartmentForm(),
          },
        });

    const apartmentRows = apartments.value.success;
    const word = Predicate.isNull(groupingWord)
      ? null
      : formatGroupingWord(groupingWord);
    const grouped = groupApartments(
      apartmentRows,
      memberships.value.success,
      word
    );
    const totalResidents = grouped.reduce(
      (total, group) => total + group.residentCount,
      0
    );
    const groupCount = grouped.filter(({ grouping }) =>
      Predicate.isNotNull(grouping)
    ).length;
    const hasGroups = groupCount > 0;
    const isEmpty = apartmentRows.length === 0;
    const addButton = () =>
      Button(h)
        .on('click', ApartmentsPanelMessage.ClickedAddApartment())
        .children(Icon(h, icons.Plus), 'Agregar Apartamento');

    const groupCard = ({
      grouping,
      title,
      items,
      counts,
      residentCount,
    }: ApartmentGroup) => {
      const canAddToGroup =
        Predicate.isNotNull(grouping) && Predicate.isNotNull(word);

      return Card(h)
        .attr('data-size', 'default')
        .children(
          CardHeader(h).children(
            CardTitle(h, { class: 'text-lg wrap-anywhere' }).children(title),
            CardDescription(h).children(
              `${countOf(items.length, ...APARTMENT_WORDS)} · ${countOf(residentCount, ...RESIDENT_WORDS)}`
            ),
            canAddToGroup
              ? CardAction(h).children(
                  Button(h, { variant: 'outline', size: 'sm' })
                    .attr('aria-label', `Agregar a ${title}`)
                    .on(
                      'click',
                      ApartmentsPanelMessage.ClickedAddToGroup({ grouping })
                    )
                    .children(
                      Icon(h, icons.Plus),
                      h.span.children(
                        'Agregar',
                        h.span.class('hidden sm:inline').children(` a ${title}`)
                      )
                    )
                )
              : null
          ),
          CardContent(h).children(
            h.ul
              .attr('aria-label', title)
              .class('grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8')
              .children(
                items.map((apartment) => {
                  const label = formatApartmentLabel(apartment, groupingWord);
                  return h.li
                    .key(apartment._id)
                    .class('min-w-0')
                    .children(
                      Predicate.isNotUndefined(apartment.deactivatedAt)
                        ? DeactivatedApartmentTile(h, {
                            number: apartment.number,
                            label,
                          })
                        : ApartmentTile(h, {
                            key: apartment._id,
                            props: {
                              number: apartment.number,
                              label,
                              residentCount: counts?.get(apartment.number) ?? 0,
                              disabled: model.removing,
                            },
                            onEmit: {
                              RequestedEdit: () =>
                                ApartmentsPanelMessage.RequestedEditApartment({
                                  apartment,
                                }),
                              RequestedRemoval: () =>
                                ApartmentsPanelMessage.RequestedRemoveApartment(
                                  { apartment }
                                ),
                            },
                          })
                    );
                })
              )
          )
        );
    };

    return h.div.class('contents').children(
      PageHeader(h, {
        eyebrow: 'Unidad residencial',
        title: 'Apartamentos',
        description: [
          'Vincula Residentes desde Membresías. Selecciona un Apartamento para editarlo o eliminarlo.',
        ],
        actions: isEmpty ? undefined : [addButton()],
      }),
      isEmpty
        ? EmptyState(h, {
            icon: icons.Building2,
            title: 'Aún no hay Apartamentos',
            description:
              'Agrega el primer Apartamento para poder invitar a sus Residentes.',
            action: [addButton()],
          })
        : h.div
            .class('flex flex-col gap-4')
            .children(
              hasGroups
                ? h.p
                    .class('text-sm text-muted-foreground')
                    .children(
                      [
                        countOf(
                          groupCount,
                          word ?? 'Agrupación',
                          pluralOf(word)
                        ),
                        countOf(apartmentRows.length, ...APARTMENT_WORDS),
                        countOf(totalResidents, ...RESIDENT_WORDS),
                      ].join(' · ')
                    )
                : null,
              grouped.map(groupCard)
            ),
      formDialog,
      removalDialog
    );
  },
});

/** The Apartamentos section with its queries and Commands. */
export const ApartmentsPanel = ApartmentsPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      RemoveApartment.layer,
      SaveApartment.layer,
      ApartmentList.layer,
      MembershipList.layer
    )
  )
);
