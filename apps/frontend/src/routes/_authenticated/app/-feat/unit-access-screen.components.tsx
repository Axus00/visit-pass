import { useCallback, useEffect, useRef, useState } from 'react';

import { QueryResult, useAction, useQuery } from '@confect/react';
import { useAuth } from '@workos-inc/authkit-react';
import * as Clock from 'effect/Clock';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schedule from 'effect/Schedule';
import {
  Building2,
  ChevronRight,
  DoorOpen,
  Home,
  LoaderCircle,
  MailQuestion,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';

import refs from '@repo/backend/refs';
import { Button, Card, Skeleton, toast } from '@repo/ui';

import * as VisitPass from '#modules/visit-pass';

import { AccessHub } from './access-hub.components';
import { PendingInvitations } from './pending-invitations.components';
import {
  type AccessibleUnit,
  type MyAccess,
  type ResidentialUnitId,
  type Role,
  formatApartmentLabel,
  formatRole,
  formatRoleWithApartment,
  formatUnitAccessError,
} from './unit-access.models';
import { UnitWorkspace } from './unit-workspace.components';

const ROLE_ICONS = {
  resident: Home,
  gatekeeper: DoorOpen,
  administrator: ShieldCheck,
} as const satisfies Record<Role, unknown>;

const CLOCK_REFRESH = Duration.minutes(1);

/**
 * The whole `/app` page body: answers Invitaciones, picks the active Unidad
 * residencial and shows what the signed-in Usuario can do there.
 */
export function UnitAccessScreen() {
  const access = useQuery(refs.public.memberships.myAccess, {});

  if (QueryResult.isFailure(access))
    return (
      <AccessHub>
        <div role="alert">
          <VisitPass.EmptyState
            icon={TriangleAlert}
            title="No pudimos consultar tus accesos"
            description={formatUnitAccessError(access.error)}
          />
        </div>
      </AccessHub>
    );

  if (!QueryResult.isSuccess(access))
    return (
      <AccessHub>
        <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </AccessHub>
    );

  if (Predicate.isNull(access.value))
    return (
      <AccessHub>
        <p
          className="flex items-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Sincronizando tu cuenta…
        </p>
      </AccessHub>
    );

  return <UnitAccess access={access.value} />;
}

export function useEnterUnit() {
  const { switchToOrganization } = useAuth();
  const ensureUnitAccess = useAction(refs.public.memberships.ensureUnitAccess);
  const [enteringUnitId, setEnteringUnitId] =
    useState<ResidentialUnitId | null>(null);
  /** WorkOS must mirror the local Membresías before the session switches to the unit. */
  const enterUnit = useCallback(
    (residentialUnitId: ResidentialUnitId) => {
      setEnteringUnitId(residentialUnitId);

      return ensureUnitAccess({ residentialUnitId })
        .then(async (result) => {
          if (Result.isFailure(result)) {
            toast.error(formatUnitAccessError(result.failure));
            return false;
          }

          await switchToOrganization({ organizationId: result.success });
          return true;
        })
        .catch(() => {
          toast.error(
            'No pudimos entrar a la Unidad residencial. Inténtalo de nuevo.'
          );
          return false;
        })
        .finally(() => setEnteringUnitId(null));
    },
    [ensureUnitAccess, switchToOrganization]
  );

  return { enterUnit, enteringUnitId };
}

function UnitAccess({ access }: { access: MyAccess }) {
  const { organizationId } = useAuth();
  const { enterUnit, enteringUnitId } = useEnterUnit();
  const hasAutoEntered = useRef(false);

  // Invitaciones caducan by date, so the screen re-reads the clock as it stays open.
  const [now, setNow] = useState(() => Effect.runSync(Clock.currentTimeMillis));
  useEffect(() => {
    const stopClock = Effect.runCallback(
      Clock.currentTimeMillis.pipe(
        Effect.tap((millis) => Effect.sync(() => setNow(millis))),
        Effect.repeat(Schedule.spaced(CLOCK_REFRESH))
      )
    );

    return () => stopClock();
  }, []);

  const activeUnit = access.units.find(
    (unit) => unit.residentialUnit.externalOrganizationId === organizationId
  );
  const hasActiveUnit = Predicate.isNotUndefined(activeUnit);
  const hasSingleUnit = access.units.length === 1;
  const autoEnterUnitId =
    !hasActiveUnit && hasSingleUnit
      ? access.units[0]?.residentialUnit._id
      : undefined;

  // The ref outlives re-renders, so a failed entry falls back to the chooser instead of looping.
  useEffect(() => {
    if (Predicate.isUndefined(autoEnterUnitId) || hasAutoEntered.current)
      return;

    hasAutoEntered.current = true;
    void enterUnit(autoEnterUnitId);
  }, [autoEnterUnitId, enterUnit]);

  const hasInvitations = access.pendingInvitations.length > 0;
  const hasUnits = access.units.length > 0;
  const invitations = hasInvitations ? (
    <PendingInvitations invitations={access.pendingInvitations} now={now} />
  ) : null;

  if (!hasUnits)
    return (
      <AccessHub
        title={hasInvitations ? 'Tus Invitaciones' : 'Tu acceso'}
        description={
          <>
            Iniciaste sesión como{' '}
            <span className="font-medium break-all text-foreground">
              {access.email}
            </span>
            .
          </>
        }
      >
        {invitations ?? (
          <VisitPass.EmptyState
            icon={MailQuestion}
            title="Sin Unidades residenciales"
            description="Inicia sesión con el correo con el que te invitaron o pide una Invitación a la administración de tu Unidad residencial."
          />
        )}
      </AccessHub>
    );

  if (!hasActiveUnit)
    return (
      <AccessHub
        title="Tus Unidades residenciales"
        description="Elige la Unidad residencial a la que quieres entrar."
      >
        {invitations}
        <UnitChooser
          units={access.units}
          enteringUnitId={enteringUnitId}
          onEnterUnit={(unit) => void enterUnit(unit._id)}
        />
      </AccessHub>
    );

  return (
    <UnitWorkspace
      key={activeUnit.residentialUnit._id}
      unit={activeUnit}
      units={access.units}
      enteringUnitId={enteringUnitId}
      onEnterUnit={enterUnit}
      now={now}
    >
      {invitations}
    </UnitWorkspace>
  );
}

export function UnitChooser({
  units,
  enteringUnitId,
  onEnterUnit,
}: {
  units: ReadonlyArray<AccessibleUnit>;
  enteringUnitId: ResidentialUnitId | null;
  onEnterUnit: (unit: AccessibleUnit['residentialUnit']) => void;
}) {
  const isEntering = Predicate.isNotNull(enteringUnitId);

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {units.map(({ residentialUnit, memberships }) => {
        const singleMembership =
          memberships.length === 1 ? memberships[0] : undefined;
        const Icon = Predicate.isUndefined(singleMembership)
          ? Building2
          : ROLE_ICONS[singleMembership.role];
        const isTarget = enteringUnitId === residentialUnit._id;
        const apartment = singleMembership?.apartment;

        return (
          <li key={residentialUnit._id} className="min-w-0">
            <Card className="group relative h-full flex-row items-center gap-4 px-5 py-5 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:bg-accent/60">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <div
                id={residentialUnit._id}
                className="flex min-w-0 flex-1 flex-col gap-0.5"
              >
                <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  {Predicate.isUndefined(singleMembership)
                    ? 'Varios accesos'
                    : formatRole(singleMembership.role)}
                </p>
                <p className="font-semibold wrap-anywhere">
                  {residentialUnit.name}
                </p>
                {Predicate.isNotNullish(apartment) ? (
                  <p className="text-sm wrap-anywhere text-muted-foreground">
                    {formatApartmentLabel(
                      apartment,
                      residentialUnit.groupingWord
                    )}
                  </p>
                ) : null}
                {Predicate.isUndefined(singleMembership)
                  ? memberships.map((membership) => (
                      <p
                        key={membership._id}
                        className="text-sm wrap-anywhere text-muted-foreground"
                      >
                        {formatRoleWithApartment(
                          membership,
                          residentialUnit.groupingWord
                        )}
                      </p>
                    ))
                  : null}
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="after:absolute after:inset-0"
                aria-label={isTarget ? 'Entrando…' : 'Entrar'}
                aria-describedby={residentialUnit._id}
                disabled={isEntering}
                onClick={() => onEnterUnit(residentialUnit)}
              >
                {isTarget ? (
                  <LoaderCircle
                    className="size-5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                )}
              </Button>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
