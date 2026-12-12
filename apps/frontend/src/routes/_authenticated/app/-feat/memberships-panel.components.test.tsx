// @vitest-environment jsdom
import { QueryResult } from '@confect/react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import refs from '@repo/backend/refs';

import { installFrontendStubs } from '#/test-harness';

import { MembershipsPanel } from './memberships-panel.components';
import type { MembershipId, MembershipSummary } from './unit-access.models';

vi.mock('@confect/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@confect/react')>()),
  useMutation: vi.fn(),
  useQuery: vi.fn(),
}));
vi.mock('convex/react', () => ({ useConvexAuth: vi.fn() }));
vi.mock('@workos-inc/authkit-react', () => ({ useAuth: vi.fn() }));

const NOW = Date.UTC(2026, 0, 15);
const invitation = {
  _id: 'pending' as MembershipId,
  name: 'Rosa',
  email: 'rosa@example.org',
  role: 'gatekeeper',
  status: 'pending',
  apartment: null,
  invitedAt: NOW - 1,
  invitationExpiresAt: NOW + 1,
  invitationDelivery: 'skipped',
} satisfies MembershipSummary;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => new EventTarget());
  const stubs = installFrontendStubs();
  stubs.setQuery(
    refs.public.memberships.list,
    QueryResult.succeed([
      invitation,
      { ...invitation, _id: 'expired', name: 'Ana', invitationExpiresAt: NOW },
      {
        ...invitation,
        _id: 'admin',
        name: 'Luis',
        role: 'administrator',
        status: 'active',
      },
    ]) as never
  );
  render(
    <MembershipsPanel
      groupingWord="torre"
      ownMembershipIds={['admin' as MembershipId]}
      now={NOW}
    />,
    { wrapper: stubs.Wrapper }
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MembershipsPanel', () => {
  it('combines role and expiry filters and resets both from the empty state', async () => {
    fireEvent.click(screen.getByRole('tab', { name: 'Porteros' }));
    expect(screen.queryByText('Luis')).toBeNull();
    fireEvent.click(screen.getByRole('combobox', { name: 'Estado' }));
    const expired = await screen.findByRole('option', { name: 'Caducadas' });
    fireEvent.mouseMove(expired);
    fireEvent.mouseDown(expired);
    fireEvent.mouseUp(expired);
    fireEvent.click(expired);
    expect(screen.getByText('Ana')).toBeDefined();
    expect(screen.queryByText('Rosa')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Administradores' }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByText('Luis')).toBeDefined();
    expect(screen.getByText('Rosa')).toBeDefined();
    expect(screen.getByText('Ana')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Revocar' })).toBeNull();
  });

  it('offers only a generic app link for the unexpired Invitación without email', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledExactlyOnceWith(
        window.location.origin + '/app'
      )
    );
  });
});
