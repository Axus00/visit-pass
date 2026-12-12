/**
 * Test-only stand-in for `@confect/js`, aliased in by the Effect UI fixture
 * build. It keeps the real module and swaps only `WebSocketClient.layer`, so
 * the app's own `Session.layerLive` binds to a client that answers from the
 * fixture world:
 *
 * - live queries read `getQuery` and re-emit on every fixture change; a
 *   `Defect` arrives as an untyped `WebSocketClientError`, as a server bug
 *   would, and `Loading` emits nothing;
 * - mutations and actions encode their args through the ref's schema, then
 *   answer through `call`: `Failure` is the ref's typed error, `Defect` an
 *   untyped `WebSocketClientError`;
 * - Convex accepts the session's token whenever AuthKit hands one over.
 */
import * as Ref from '@confect/core/Ref';
import {
  HttpClient,
  WebSocketClient as LiveWebSocketClient,
} from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Queue from 'effect/Queue';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';

import type { CallName, QueryName, QueryState } from '../fixture/protocol';
import * as Fixture from '../fixture/runtime';

type Client = Parameters<typeof LiveWebSocketClient.WebSocketClient.of>[0];
/** What a subscription pushes, before the app's own types narrow it. */
type Pushed = Result.Result<unknown, unknown>;

const untyped = (message: string) =>
  new LiveWebSocketClient.WebSocketClientError({ cause: new Error(message) });

/** Each change of the query's world value, from now on; `Loading` emits nothing. */
const queryStates = (name: QueryName) =>
  Stream.callback<QueryState<QueryName>>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        let last: QueryState<QueryName> | undefined;
        const emit = () => {
          const state = Fixture.getQuery(name);
          if (state === last) return;
          last = state;
          Queue.offerUnsafe(queue, state);
        };
        emit();
        return Fixture.subscribe(emit);
      }),
      (unsubscribe) => Effect.sync(unsubscribe)
    )
  );

const reactiveQueryResult = (
  ref: Ref.AnyPublicQuery,
  args?: unknown
): Stream.Stream<Pushed> =>
  Stream.suspend((): Stream.Stream<Pushed> => {
    const encoded = Result.try(() =>
      Ref.encodeArgsSync(ref, (args ?? {}) as never)
    );
    if (Result.isFailure(encoded))
      return Stream.succeed(Result.fail(untyped(String(encoded.failure))));

    const name = Ref.getConvexFunctionName(ref) as QueryName;
    return queryStates(name).pipe(
      Stream.filter((state) => state._tag !== 'Loading'),
      Stream.map((state): Pushed => {
        if (state._tag === 'Success') return Result.succeed(state.value);
        if (state._tag === 'Failure') return Result.fail(state.error);
        return Result.fail(
          untyped(state._tag === 'Defect' ? state.message : '')
        );
      })
    );
  });

const invoke = (ref: Ref.Any, args?: unknown) =>
  Effect.gen(function* () {
    yield* Effect.try({
      try: () => Ref.encodeArgsSync(ref, (args ?? {}) as never),
      catch: (cause) => untyped(String(cause)),
    });
    const name = Ref.getConvexFunctionName(ref) as CallName;
    const outcome = yield* Effect.promise(() => Fixture.call(name, args ?? {}));
    if (outcome._tag === 'Success') return outcome.value as unknown;
    if (outcome._tag === 'Failure')
      return yield* Effect.fail<unknown>(outcome.error);
    return yield* untyped(outcome.message);
  });

const fixtureClient = (url: string): Client => {
  const client = {
    url,
    setAuth: (
      fetchToken: (args: {
        forceRefreshToken: boolean;
      }) => Effect.Effect<string | null | undefined, never, unknown>,
      onChange?: (
        isAuthenticated: boolean
      ) => Effect.Effect<void, never, unknown>
    ) =>
      Effect.gen(function* () {
        const token = yield* fetchToken({ forceRefreshToken: false });
        if (Predicate.isUndefined(onChange)) return;
        yield* Effect.forkDetach(onChange(Predicate.isNotNullish(token)));
      }),
    query: (ref: Ref.AnyPublicQuery, args?: unknown) =>
      reactiveQueryResult(ref, args).pipe(
        Stream.runHead,
        Effect.flatMap((first) =>
          first._tag === 'None' ? Effect.never : Effect.fromResult(first.value)
        )
      ),
    mutation: invoke,
    action: invoke,
    reactiveQuery: (ref: Ref.AnyPublicQuery, args?: unknown) =>
      reactiveQueryResult(ref, args).pipe(
        Stream.mapEffect((result) => Effect.fromResult(result))
      ),
    reactiveQueryResult,
  };
  return client as unknown as Client;
};

export { HttpClient };

/** `@confect/js`'s `WebSocketClient`, with a `layer` that answers from the fixture. */
export const WebSocketClient: typeof LiveWebSocketClient = {
  ...LiveWebSocketClient,
  layer: (address: string) =>
    Layer.succeed(LiveWebSocketClient.WebSocketClient, fixtureClient(address)),
};
