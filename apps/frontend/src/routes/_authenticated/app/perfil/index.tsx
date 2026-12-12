import { QueryResult, useQuery } from '@confect/react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useAuth } from '@workos-inc/authkit-react';
import * as Predicate from 'effect/Predicate';
import { ArrowLeft, KeyRound, LogOut } from 'lucide-react';

import refs from '@repo/backend/refs';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  ToggleGroup,
  ToggleGroupItem,
} from '@repo/ui';

import * as Authentication from '#modules/authentication';
import * as CommonUI from '#modules/common-ui';
import * as Theme from '#modules/theme';
import * as VisitPass from '#modules/visit-pass';
import * as AppRouteFeat from '#routes/_authenticated/app/-feat';

export const Route = createFileRoute('/_authenticated/app/perfil/')({
  component: ProfilePage,
});

/** The signed-in Usuario: identity, Membresías, appearance and sign-out. */
function ProfilePage() {
  const { user, organizationId } = useAuth();
  const me = useQuery(refs.public.users.me, {});
  const access = useQuery(refs.public.memberships.myAccess, {});
  const { enterUnit, enteringUnitId } = AppRouteFeat.useEnterUnit();
  const navigate = useNavigate();
  const { preference } = Theme.useTheme();

  const memberships = (() => {
    if (QueryResult.isFailure(access))
      return (
        <p role="alert" className="text-destructive">
          {AppRouteFeat.formatUnitAccessError(access.error)}
        </p>
      );
    const isSyncing =
      !QueryResult.isSuccess(access) || Predicate.isNull(access.value);
    if (isSyncing) return <Skeleton className="h-16" />;
    if (access.value.units.length === 0)
      return (
        <p className="text-muted-foreground">
          Aún no tienes Membresías activas.
        </p>
      );
    return (
      <AppRouteFeat.UnitChooser
        units={access.value.units}
        enteringUnitId={enteringUnitId}
        onEnterUnit={async (unit) => {
          const alreadyActive = unit.externalOrganizationId === organizationId;
          const entered = alreadyActive || (await enterUnit(unit._id));
          if (entered) await navigate({ to: '/app' });
        }}
      />
    );
  })();
  const storedUser = QueryResult.isSuccess(me) ? me.value : null;
  const hasLastSignIn =
    Predicate.isNotNull(storedUser) &&
    Predicate.isNotNull(storedUser.lastSignInAt);

  const firstName = user?.firstName ?? storedUser?.firstName ?? null;
  const lastName = user?.lastName ?? storedUser?.lastName ?? null;
  const email = user?.email ?? storedUser?.email ?? '';
  const hasName =
    Predicate.isNotNull(firstName) || Predicate.isNotNull(lastName);
  const displayName = hasName
    ? Authentication.getUserDisplayName(firstName, lastName)
    : email || 'Tu cuenta';
  const pictureUrl = user?.profilePictureUrl ?? storedUser?.profilePictureUrl;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="bg-navy text-navy-foreground">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-6 px-4 py-4 sm:px-6">
          <AppRouteFeat.BrandMark />
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-10">
        <CommonUI.NavLinkButton
          to="/app"
          variant="ghost"
          className="-ml-2 w-fit"
        >
          <ArrowLeft aria-hidden="true" />
          Volver a la app
        </CommonUI.NavLinkButton>
        <VisitPass.PageHeader title="Mi perfil" />

        <Card>
          <CardContent className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <Avatar className="size-20">
              <AvatarImage
                src={pictureUrl ?? undefined}
                alt={displayName}
                referrerPolicy="no-referrer"
              />
              <AvatarFallback className="text-xl">
                {VisitPass.initialsOf(displayName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-xl font-semibold">{displayName}</p>
              <p className="break-all text-muted-foreground">{email}</p>
              {hasLastSignIn ? (
                <p className="text-xs text-muted-foreground">
                  Último inicio de sesión:{' '}
                  {new Intl.DateTimeFormat('es-CO', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(storedUser.lastSignInAt)}
                </p>
              ) : null}
            </div>
          </CardContent>
          <CardContent>
            <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Tu nombre, correo, foto y contraseña los administra el proveedor
              de inicio de sesión. Puedes cambiarlos allí.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Mis Membresías</CardTitle>
            <CardDescription>
              Las Unidades residenciales donde tienes un Rol.
            </CardDescription>
          </CardHeader>
          <CardContent>{memberships}</CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Apariencia</CardTitle>
            <CardDescription>Se guarda en este dispositivo.</CardDescription>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              variant="outline"
              aria-label="Apariencia"
              value={[preference]}
              onValueChange={(values) => {
                const choice = Theme.OPTIONS.find(
                  (option) => option.value === values[0]
                );
                if (Predicate.isNotUndefined(choice))
                  Theme.setThemePreference(choice.value);
              }}
              className="grid w-full grid-cols-1 sm:grid-cols-3"
            >
              {Theme.OPTIONS.map(({ value, label, Icon }) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="h-12 justify-start gap-3 px-4 data-pressed:border-primary data-pressed:bg-primary/10 data-pressed:text-primary"
                >
                  <Icon aria-hidden="true" />
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardContent>
        </Card>

        <CommonUI.NavLinkButton
          to="/signout"
          variant="destructive"
          size="lg"
          className="w-full sm:w-fit"
        >
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </CommonUI.NavLinkButton>
      </main>
    </div>
  );
}
