import { type ReactNode, useState } from 'react';

import { Tabs as Navigation } from '@base-ui/react/tabs';
import { useMediaQuery } from '@uidotdev/usehooks';
import { useAuth } from '@workos-inc/authkit-react';
import * as Predicate from 'effect/Predicate';
import {
  Building2,
  Check,
  ChevronsUpDown,
  Home,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';

import {
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  TabsContent,
} from '@repo/ui';

import * as Authentication from '#modules/authentication';

import { AccessHub } from './access-hub.components';
import { AdminOverview } from './admin-overview.components';
import {
  ApartmentsPanel,
  UnitSettingsPanel,
} from './apartments-panel.components';
import { BrandMark } from './brand.components';
import { MembershipsPanel } from './memberships-panel.components';
import {
  type AccessibleUnit,
  type ResidentialUnitId,
  formatRole,
  formatRoleWithApartment,
} from './unit-access.models';

const ADMIN_SECTIONS = [
  { value: 'home', label: 'Inicio', icon: LayoutDashboard },
  { value: 'memberships', label: 'Membresías', icon: Users },
  { value: 'apartments', label: 'Apartamentos', icon: Building2 },
  { value: 'settings', label: 'Ajustes', icon: Settings },
] as const;

/** Sections change the view only. The active organization still comes from WorkOS. */
export function UnitWorkspace({
  unit,
  units,
  enteringUnitId,
  onEnterUnit,
  now,
  children,
}: {
  unit: AccessibleUnit;
  units: ReadonlyArray<AccessibleUnit>;
  enteringUnitId: ResidentialUnitId | null;
  onEnterUnit: (residentialUnitId: ResidentialUnitId) => void;
  now: number;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const isDesktop = useMediaQuery('(min-width: 64rem)');
  const [section, setSection] = useState('home');
  const { residentialUnit, memberships } = unit;
  const { name, groupingWord } = residentialUnit;
  const isAdministrator = memberships.some(
    ({ role }) => role === 'administrator'
  );
  const roles = [
    ...new Set(memberships.map(({ role }) => formatRole(role))),
  ].join(' · ');
  const isSwitching = Predicate.isNotNull(enteringUnitId);
  const canSwitch = units.length > 1;

  const inSidebar = isAdministrator && isDesktop;
  const switcher = canSwitch ? (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isSwitching}
        aria-label="Cambiar de Unidad residencial"
        render={
          inSidebar ? (
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-3 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            />
          ) : (
            <Button
              variant="outline"
              size={isAdministrator ? 'icon' : 'default'}
            />
          )
        }
      >
        {inSidebar ? (
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">
              {name}
            </span>
            <span className="truncate text-xs text-sidebar-primary">
              {roles}
            </span>
          </span>
        ) : null}
        {!isAdministrator
          ? isSwitching
            ? 'Entrando…'
            : 'Cambiar de unidad'
          : null}
        <ChevronsUpDown className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={inSidebar ? 'top' : 'bottom'}
        align={inSidebar ? 'start' : 'end'}
        className="w-72 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Mis Unidades residenciales</DropdownMenuLabel>
          {units.map((candidate) => {
            const target = candidate.residentialUnit;
            const isCurrent = target._id === residentialUnit._id;
            return (
              <DropdownMenuItem
                key={target._id}
                disabled={isCurrent}
                onClick={() => onEnterUnit(target._id)}
              >
                <Check
                  className={isCurrent ? undefined : 'invisible'}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{target.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {candidate.memberships
                      .map((membership) =>
                        formatRoleWithApartment(membership, target.groupingWord)
                      )
                      .join(' · ')}
                  </span>
                </span>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;

  if (!isAdministrator)
    return (
      <AccessHub
        title={name}
        description="Tus Membresías en esta Unidad residencial."
        actions={switcher}
      >
        {children}
        <ul className="grid gap-4 sm:grid-cols-2">
          {memberships.map((membership) => {
            const Icon = membership.role === 'resident' ? Home : ShieldCheck;
            return (
              <li key={membership._id}>
                <Card className="flex-row items-center gap-4 p-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                    <Icon aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">
                      {formatRoleWithApartment(membership, groupingWord)}
                    </p>
                    <p className="text-sm text-success">Membresía activa</p>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </AccessHub>
    );

  const navigate = (value: string) => {
    setSection(value);
    document.documentElement.scrollTop = 0;
  };

  return (
    <Navigation.Root
      orientation={isDesktop ? 'vertical' : 'horizontal'}
      value={section}
      onValueChange={(value) => {
        if (Predicate.isString(value)) navigate(value);
      }}
      className="flex min-h-dvh flex-col bg-background text-foreground"
    >
      <aside className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:inset-y-0 lg:right-auto lg:flex lg:w-64 lg:flex-col lg:border-0 lg:bg-sidebar lg:text-sidebar-foreground">
        <div className="hidden px-5 pt-6 pb-8 lg:block">
          <BrandMark className="text-sidebar-accent-foreground" />
        </div>
        <Navigation.List
          aria-label="Navegación principal"
          className="mx-auto flex max-w-lg items-stretch justify-around px-1 py-2 lg:mx-0 lg:flex-1 lg:flex-col lg:justify-start lg:gap-1 lg:px-3 lg:py-0"
        >
          {ADMIN_SECTIONS.map(({ value, label, icon: Icon }) => (
            <Navigation.Tab
              key={value}
              value={value}
              className="group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[0.65rem] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs lg:h-11 lg:flex-none lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:text-sidebar-foreground/85 lg:hover:bg-sidebar-accent lg:hover:text-sidebar-accent-foreground lg:focus-visible:ring-sidebar-ring data-active:text-primary lg:data-active:bg-sidebar-accent lg:data-active:text-sidebar-primary lg:data-active:before:absolute lg:data-active:before:inset-y-2 lg:data-active:before:-left-3 lg:data-active:before:w-1 lg:data-active:before:rounded-r-full lg:data-active:before:bg-sidebar-primary"
            >
              <span className="grid h-8 w-12 place-items-center rounded-full max-lg:group-data-active:bg-primary max-lg:group-data-active:text-primary-foreground lg:size-5">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {label}
            </Navigation.Tab>
          ))}
        </Navigation.List>
        <div className="mt-auto hidden p-3 lg:block">
          {isDesktop ? switcher : null}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground lg:hidden">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              <h2 className="truncate font-semibold">{name}</h2>
              <p className="text-xs wrap-anywhere text-muted-foreground">
                {isSwitching ? 'Entrando…' : roles}
              </p>
            </div>
            {isDesktop ? null : switcher}
            <Authentication.UserAvatarMenu user={user} />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-8 lg:pb-12">
          {children}
          <TabsContent className="flex min-w-0 flex-col gap-6" value="home">
            <AdminOverview unit={unit} now={now} onNavigate={navigate} />
          </TabsContent>
          <TabsContent
            className="flex min-w-0 flex-col gap-6"
            value="memberships"
          >
            <MembershipsPanel
              groupingWord={groupingWord}
              ownMembershipIds={memberships.map(({ _id }) => _id)}
              now={now}
            />
          </TabsContent>
          <TabsContent
            className="flex min-w-0 flex-col gap-6"
            value="apartments"
          >
            <ApartmentsPanel groupingWord={groupingWord} />
          </TabsContent>
          <TabsContent className="flex min-w-0 flex-col gap-6" value="settings">
            <UnitSettingsPanel groupingWord={groupingWord} />
          </TabsContent>
        </main>
      </div>
    </Navigation.Root>
  );
}
