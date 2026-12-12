import { useState } from 'react';

import { QueryResult, useQuery } from '@confect/react';
import * as Predicate from 'effect/Predicate';
import {
  ArrowRight,
  Building2,
  Home,
  MailQuestion,
  UserPlus,
  Users,
} from 'lucide-react';

import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@repo/ui';

import * as VisitPass from '#modules/visit-pass';

import { ApartmentFormDialog } from './apartment-form-dialog.components';
import { InviteMembershipDialog } from './invite-membership-dialog.components';
import {
  type AccessibleUnit,
  formatApartmentLabel,
  formatRoleWithApartment,
  formatUnitAccessError,
} from './unit-access.models';

/** Summarizes the same unit-scoped lists the Administrador can manage. */
export function AdminOverview({
  unit,
  now,
  onNavigate,
}: {
  unit: AccessibleUnit;
  now: number;
  onNavigate: (section: 'memberships' | 'apartments') => void;
}) {
  const memberships = useQuery(refs.public.memberships.list, {});
  const apartments = useQuery(refs.public.apartments.list, {});
  const [dialog, setDialog] = useState<'invite' | 'apartment' | null>(null);
  const { name, groupingWord } = unit.residentialUnit;

  if (QueryResult.isFailure(memberships))
    return (
      <p role="alert" className="text-destructive">
        {formatUnitAccessError(memberships.error)}
      </p>
    );
  if (QueryResult.isFailure(apartments))
    return (
      <p role="alert" className="text-destructive">
        {formatUnitAccessError(apartments.error)}
      </p>
    );

  const isLoading =
    !QueryResult.isSuccess(memberships) || !QueryResult.isSuccess(apartments);
  if (isLoading) return <Skeleton className="h-56 w-full" />;

  const active = memberships.value.filter(
    (member) => member.status === 'active'
  );
  const pending = memberships.value.filter(
    (member) =>
      member.status === 'pending' &&
      !MembershipsShared.isInvitationExpired(member, now)
  );
  const available = apartments.value.filter((apartment) =>
    Predicate.isUndefined(apartment.deactivatedAt)
  );
  const recent = [...active, ...pending]
    .sort((a, b) => b.invitedAt - a.invitedAt)
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <VisitPass.PageHeader
        eyebrow="Panel del Administrador"
        title={name}
        description="Gestiona las Membresías y los Apartamentos de tu Unidad residencial."
        actions={
          <>
            <Button onClick={() => setDialog('invite')}>
              <UserPlus aria-hidden="true" />
              Invitar persona
            </Button>
            <Button variant="outline" onClick={() => setDialog('apartment')}>
              <Building2 aria-hidden="true" />
              Agregar Apartamento
            </Button>
          </>
        }
      />
      <section
        aria-label="Resumen de la unidad"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        <VisitPass.StatCard
          label="Membresías activas"
          value={active.length}
          icon={Users}
          tone="primary"
        />
        <VisitPass.StatCard
          label="Apartamentos"
          value={available.length}
          icon={Building2}
          tone="navy"
        />
        <VisitPass.StatCard
          label="Membresías de Residente"
          value={active.filter((member) => member.role === 'resident').length}
          icon={Home}
        />
        <VisitPass.StatCard
          label="Invitaciones pendientes"
          value={pending.length}
          icon={MailQuestion}
        />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <Card className="gap-0 pb-0 xl:col-span-2">
          <CardHeader className="items-center border-b pb-4">
            <CardTitle>Membresías recientes</CardTitle>
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('memberships')}
              >
                Ver todas <ArrowRight aria-hidden="true" />
              </Button>
            </CardAction>
          </CardHeader>
          <ul className="divide-y">
            {recent.map((member) => (
              <li
                key={member._id}
                className="flex items-center gap-3 px-4 py-4 sm:px-6"
              >
                <VisitPass.InitialsAvatar
                  initials={VisitPass.initialsOf(member.name)}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{member.name}</p>
                  <p className="text-xs wrap-anywhere text-muted-foreground">
                    {formatRoleWithApartment(member, groupingWord)}
                  </p>
                </div>
                {member.status === 'active' ? (
                  <Badge variant="success">Activa</Badge>
                ) : (
                  <Badge variant="warning">Pendiente</Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="gap-0 pb-0">
          <CardHeader className="items-center border-b pb-4">
            <CardTitle>Apartamentos</CardTitle>
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('apartments')}
              >
                Ver todos <ArrowRight aria-hidden="true" />
              </Button>
            </CardAction>
          </CardHeader>
          {available.length === 0 ? (
            <VisitPass.EmptyState
              icon={Building2}
              title="Aún no hay Apartamentos"
              className="m-4"
            />
          ) : (
            <ul className="divide-y">
              {available.slice(0, 5).map((apartment) => (
                <li
                  key={apartment._id}
                  className="flex items-center gap-3 px-6 py-3.5 font-medium wrap-anywhere"
                >
                  <Building2
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {formatApartmentLabel(apartment, groupingWord)}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {dialog === 'invite' ? (
        <InviteMembershipDialog
          open
          onOpenChange={() => setDialog(null)}
          apartments={apartments.value}
          groupingWord={groupingWord}
        />
      ) : null}
      {dialog === 'apartment' ? (
        <ApartmentFormDialog
          open
          onOpenChange={() => setDialog(null)}
          apartment={null}
          defaultGrouping=""
          groupingWord={groupingWord}
        />
      ) : null}
    </div>
  );
}
