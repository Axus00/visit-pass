import { useState } from 'react';

import { QueryResult, useMutation, useQuery } from '@confect/react';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import { Building2, Ellipsis, Pencil, Plus, Trash2, Users } from 'lucide-react';

import refs from '@repo/backend/refs';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
  cn,
  toast,
} from '@repo/ui';

import * as CommonUI from '#modules/common-ui';
import * as Forms from '#modules/forms';
import * as VisitPass from '#modules/visit-pass';

import { ApartmentFormDialog } from './apartment-form-dialog.components';
import {
  type Apartment,
  type GroupingWord,
  formatApartmentLabel,
  formatApartmentRemoval,
  formatGroupingWord,
  formatUnitAccessError,
} from './unit-access.models';

const NO_GROUPINGS = 'none' as const;

const GROUPING_WORD_OPTIONS = [
  { value: NO_GROUPINGS, label: 'Sin Agrupaciones' },
  ...ResidentialUnitsShared.GROUPING_WORDS.map((groupingWord) => ({
    value: groupingWord,
    label: formatGroupingWord(groupingWord),
  })),
];

type GroupingWordOption = (typeof GROUPING_WORD_OPTIONS)[number]['value'];

export function UnitSettingsPanel({
  groupingWord,
}: {
  groupingWord: GroupingWord;
}) {
  const updateGroupingWord = useMutation(
    refs.public.residentialUnits.updateGroupingWord
  );
  const [isBusy, setIsBusy] = useState(false);

  const changeGroupingWord = async (option: GroupingWordOption) => {
    setIsBusy(true);
    const result = await updateGroupingWord({
      groupingWord: option === NO_GROUPINGS ? null : option,
    });
    setIsBusy(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success('Agrupación actualizada.');
  };

  return (
    <>
      <VisitPass.PageHeader
        eyebrow="Unidad residencial"
        title="Ajustes"
        description="Define cómo se identifican los Apartamentos de la unidad."
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="size-5 text-primary" aria-hidden="true" />
            Agrupaciones
          </CardTitle>
          <CardDescription>
            Elige cómo se llama cada grupo de Apartamentos. Si cada número es
            único en la unidad, puedes elegir «Sin Agrupaciones».
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Forms.OptionSelect
            label="Agrupación de la Unidad residencial"
            value={groupingWord ?? NO_GROUPINGS}
            options={GROUPING_WORD_OPTIONS}
            onValueChange={(option) => void changeGroupingWord(option)}
            disabled={isBusy}
          />
          <p className="text-xs text-muted-foreground">
            El cambio se guarda al elegir una opción. Los Apartamentos conservan
            su número y su grupo actual.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

function countOf(count: number, singular: string, plural: string) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

const APARTMENT_WORDS = ['Apartamento', 'Apartamentos'] as const;
const RESIDENT_WORDS = ['Residente activo', 'Residentes activos'] as const;

export function ApartmentsPanel({
  groupingWord,
}: {
  groupingWord: GroupingWord;
}) {
  const apartments = useQuery(refs.public.apartments.list, {});
  const memberships = useQuery(refs.public.memberships.list, {});
  const remove = useMutation(refs.public.apartments.remove);
  const [form, setForm] = useState<{
    apartment: Apartment | null;
    grouping: string;
  } | null>(null);
  const [apartmentToRemove, setApartmentToRemove] = useState<Apartment | null>(
    null
  );
  const [isBusy, setIsBusy] = useState(false);

  const removeApartment = async (apartment: Apartment) => {
    setIsBusy(true);
    const result = await remove({ apartmentId: apartment._id });
    setIsBusy(false);
    setApartmentToRemove(null);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success(formatApartmentRemoval(result.success));
  };

  const error = QueryResult.isFailure(apartments)
    ? apartments.error
    : QueryResult.isFailure(memberships)
      ? memberships.error
      : null;
  if (Predicate.isNotNull(error))
    return (
      <p className="text-sm text-destructive" role="alert">
        {formatUnitAccessError(error)}
      </p>
    );

  const isReady =
    QueryResult.isSuccess(apartments) && QueryResult.isSuccess(memberships);
  if (!isReady)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );

  // A unit's Agrupación and number together identify one Apartamento.
  const residentCounts = new Map<string | null, Map<string, number>>();
  for (const { role, status, apartment } of memberships.value) {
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

  const groups = new Map<string | null, Apartment[]>();
  for (const apartment of apartments.value) {
    const group = groups.get(apartment.grouping) ?? [];
    group.push(apartment);
    groups.set(apartment.grouping, group);
  }
  const word = Predicate.isNull(groupingWord)
    ? null
    : formatGroupingWord(groupingWord);
  const grouped = [...groups].map(([grouping, items]) => {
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
  const totalResidents = grouped.reduce(
    (total, group) => total + group.residentCount,
    0
  );
  const groupCount = groups.size - Number(groups.has(null));
  const hasGroups = groupCount > 0;
  const addButton = (
    <Button onClick={() => setForm({ apartment: null, grouping: '' })}>
      <Plus aria-hidden="true" />
      Agregar Apartamento
    </Button>
  );
  const isEmpty = apartments.value.length === 0;

  return (
    <>
      <VisitPass.PageHeader
        eyebrow="Unidad residencial"
        title="Apartamentos"
        description="Vincula Residentes desde Membresías. Selecciona un Apartamento para editarlo o eliminarlo."
        actions={isEmpty ? null : addButton}
      />
      {isEmpty ? (
        <VisitPass.EmptyState
          icon={Building2}
          title="Aún no hay Apartamentos"
          description="Agrega el primer Apartamento para poder invitar a sus Residentes."
          action={addButton}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {hasGroups ? (
            <p className="text-sm text-muted-foreground">
              {[
                countOf(
                  groupCount,
                  word ?? 'Agrupación',
                  Predicate.isNull(word)
                    ? 'Agrupaciones'
                    : word === 'Interior'
                      ? 'Interiores'
                      : `${word}s`
                ),
                countOf(apartments.value.length, ...APARTMENT_WORDS),
                countOf(totalResidents, ...RESIDENT_WORDS),
              ].join(' · ')}
            </p>
          ) : null}
          {grouped.map(({ grouping, title, items, counts, residentCount }) => {
            const canAddToGroup =
              Predicate.isNotNull(grouping) && Predicate.isNotNull(word);
            return (
              <Card key={grouping ?? ''}>
                <CardHeader>
                  <CardTitle className="text-lg wrap-anywhere">
                    {title}
                  </CardTitle>
                  <CardDescription>
                    {countOf(items.length, ...APARTMENT_WORDS)} ·{' '}
                    {countOf(residentCount, ...RESIDENT_WORDS)}
                  </CardDescription>
                  {canAddToGroup ? (
                    <CardAction>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Agregar a ${title}`}
                        onClick={() => setForm({ apartment: null, grouping })}
                      >
                        <Plus aria-hidden="true" />
                        <span>
                          Agregar
                          <span className="hidden sm:inline"> a {title}</span>
                        </span>
                      </Button>
                    </CardAction>
                  ) : null}
                </CardHeader>
                <CardContent>
                  <ul
                    aria-label={title}
                    className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8"
                  >
                    {items.map((apartment) => (
                      <li key={apartment._id} className="min-w-0">
                        <ApartmentTile
                          apartment={apartment}
                          groupingWord={groupingWord}
                          count={counts?.get(apartment.number) ?? 0}
                          disabled={isBusy}
                          onEdit={() =>
                            setForm({
                              apartment,
                              grouping: apartment.grouping ?? '',
                            })
                          }
                          onRemove={() => setApartmentToRemove(apartment)}
                        />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {Predicate.isNotNull(form) ? (
        <ApartmentFormDialog
          open
          onOpenChange={(open) => {
            if (!open) setForm(null);
          }}
          apartment={form.apartment}
          defaultGrouping={form.grouping}
          groupingWord={groupingWord}
        />
      ) : null}

      <CommonUI.FormDialog
        open={Predicate.isNotNull(apartmentToRemove)}
        onOpenChange={(open) => {
          if (open) return;

          setApartmentToRemove(null);
        }}
        title="Eliminar Apartamento"
        description={
          Predicate.isNull(apartmentToRemove)
            ? ''
            : `Vas a eliminar ${formatApartmentLabel(apartmentToRemove, groupingWord)}. Si ya tuvo Membresías, se desactivará y no podrás elegirlo al invitar.`
        }
        onSubmit={() => {
          if (isBusy) return;
          if (Predicate.isNull(apartmentToRemove)) return;
          void removeApartment(apartmentToRemove);
        }}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => setApartmentToRemove(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={isBusy}>
              Eliminar
            </Button>
          </>
        }
      >
        {null}
      </CommonUI.FormDialog>
    </>
  );
}

function ApartmentTile({
  apartment,
  groupingWord,
  count,
  disabled,
  onEdit,
  onRemove,
}: {
  apartment: Apartment;
  groupingWord: GroupingWord;
  count: number;
  disabled: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const label = formatApartmentLabel(apartment, groupingWord);
  if (Predicate.isNotUndefined(apartment.deactivatedAt))
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 rounded-lg border bg-muted px-1 py-2.5 text-muted-foreground">
        <span
          className="max-w-full truncate font-semibold tabular-nums"
          title={label}
        >
          {apartment.number}
        </span>
        <span className="text-xs wrap-anywhere">Desactivado</span>
      </div>
    );

  const hasResidents = count > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={label}
        aria-label={`${label}, ${countOf(count, ...RESIDENT_WORDS)}`}
        disabled={disabled}
        className={cn(
          'relative flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-center transition-colors outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-primary',
          hasResidents
            ? 'bg-card'
            : 'border-dashed bg-muted/40 text-muted-foreground'
        )}
      >
        <span className="max-w-full truncate text-sm font-semibold tabular-nums">
          {apartment.number}
        </span>
        <span
          className={cn(
            'flex items-center gap-1 text-xs',
            hasResidents ? 'text-primary' : 'text-muted-foreground'
          )}
        >
          <Users className="size-3" aria-hidden="true" />
          {count}
          <Ellipsis
            className="absolute right-1 bottom-1 size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onEdit}>
            <Pencil aria-hidden="true" /> Editar
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onRemove}>
            <Trash2 aria-hidden="true" /> Eliminar
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
