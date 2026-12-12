// @vitest-environment jsdom
import { QueryResult } from '@confect/react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import * as Result from 'effect/Result';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import refs from '@repo/backend/refs';

import { type FrontendStubs, installFrontendStubs } from '#/test-harness';

import { ApartmentsPanel } from './apartments-panel.components';

vi.mock('@confect/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@confect/react')>()),
  useMutation: vi.fn(),
  useQuery: vi.fn(),
}));
vi.mock('convex/react', () => ({ useConvexAuth: vi.fn() }));
vi.mock('@workos-inc/authkit-react', () => ({ useAuth: vi.fn() }));

let stubs: FrontendStubs;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => new EventTarget());
  stubs = installFrontendStubs();
  stubs.mutation.mockResolvedValue(Result.succeed(null));

  const north = { grouping: 'Norte', number: '101' };
  const south = { grouping: 'Sur', number: '101' };
  stubs.setQuery(
    refs.public.apartments.list,
    QueryResult.succeed([
      { _id: 'north', ...north },
      { _id: 'south', ...south },
      { _id: 'old', grouping: null, number: '302', deactivatedAt: 1 },
    ]) as never
  );
  stubs.setQuery(
    refs.public.memberships.list,
    QueryResult.succeed([
      { role: 'resident', status: 'active', apartment: north },
      { role: 'resident', status: 'pending', apartment: north },
      { role: 'resident', status: 'revoked', apartment: south },
    ]) as never
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps equal numbers in different groups separate and only counts active residents', () => {
  render(<ApartmentsPanel groupingWord="torre" />, { wrapper: stubs.Wrapper });

  expect(
    screen.getByRole('button', {
      name: 'Torre Norte · Apto 101, 1 Residente activo',
    })
  ).toBeDefined();
  expect(
    screen.getByRole('button', {
      name: 'Torre Sur · Apto 101, 0 Residentes activos',
    })
  ).toBeDefined();
  expect(screen.getByText('Desactivado')).toBeDefined();
  expect(screen.queryByRole('button', { name: /302/ })).toBeNull();
});

it('uses the selected group when creating an apartment from its card', async () => {
  render(<ApartmentsPanel groupingWord="bloque" />, { wrapper: stubs.Wrapper });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar a Bloque Sur' }));
  fireEvent.change(await screen.findByRole('textbox', { name: /Número/ }), {
    target: { value: '203' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

  await waitFor(() => {
    expect(stubs.mutation).toHaveBeenCalledExactlyOnceWith({
      grouping: 'Sur',
      number: '203',
    });
  });
});
