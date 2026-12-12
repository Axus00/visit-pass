/**
 * Test-only stand-in for `@confect/react`, aliased in by the React fixture
 * build. It keeps the real module's exports and swaps only the three hooks the
 * app calls, mirroring `src/test-harness.tsx`: subscriptions read the fixture
 * world, and calls still encode their args through the ref's own schema.
 */
import { useMemo, useSyncExternalStore } from 'react';

import * as Ref from '@confect/core/Ref';
// Resolved to the real package: the fixture plugin only redirects app imports.
import { QueryResult } from '@confect/react';
import * as Result from 'effect/Result';

import type {
  CallName,
  CallOutcome,
  QueryName,
  QueryState,
} from '../fixture/protocol';
import * as Fixture from '../fixture/runtime';

export * from '@confect/react';

type Answered = Exclude<QueryState<QueryName>, { _tag: 'Defect' }>;

const LOADING: QueryState<QueryName> = { _tag: 'Loading' };
// One QueryResult per world value keeps identities stable across renders.
const results = new WeakMap<
  Answered,
  QueryResult.QueryResult<unknown, unknown>
>();

const toQueryResult = (
  state: Answered
): QueryResult.QueryResult<unknown, unknown> => {
  const cached = results.get(state);
  if (cached !== undefined) return cached;

  const result =
    state._tag === 'Loading'
      ? QueryResult.load(false)
      : state._tag === 'Success'
        ? QueryResult.succeed<unknown>(state.value)
        : QueryResult.fail<unknown>(state.error);
  results.set(state, result);
  return result;
};

const SKIPPED = QueryResult.load(true);

export const useQuery = (ref: Ref.AnyPublicQuery, args?: unknown) => {
  const name = Ref.getConvexFunctionName(ref) as QueryName;
  const isSkipped = args === 'skip';
  const state = useSyncExternalStore(
    Fixture.subscribe,
    () =>
      (isSkipped ? LOADING : Fixture.getQuery(name)) as QueryState<QueryName>
  );

  return useMemo(() => {
    if (isSkipped) return SKIPPED;
    // An untyped server error throws from the hook, as Confect's does.
    if (state._tag === 'Defect') throw new Error(state.message);

    return toQueryResult(state);
  }, [isSkipped, state]);
};

const invoke = (ref: Ref.Any, args: unknown) => {
  const name = Ref.getConvexFunctionName(ref) as CallName;

  return Promise.resolve()
    .then(() => Ref.encodeArgsSync(ref, (args ?? {}) as never))
    .then(() => Fixture.call(name, args ?? {}))
    .then((outcome: CallOutcome<CallName>) => {
      if (outcome._tag === 'Defect') throw new Error(outcome.message);

      const result =
        outcome._tag === 'Success'
          ? Result.succeed(outcome.value)
          : Result.fail(outcome.error);

      return Ref.hasErrorSchema(ref) ? result : Result.getOrThrow(result);
    });
};

export const useMutation = (ref: Ref.AnyPublicMutation) =>
  useMemo(() => {
    const mutation = (args?: unknown) => invoke(ref, args);
    return Object.assign(mutation, { withOptimisticUpdate: () => mutation });
  }, [ref]);

export const useAction = (ref: Ref.AnyPublicAction) =>
  useMemo(() => (args?: unknown) => invoke(ref, args), [ref]);
