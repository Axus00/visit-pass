/** Typed Convex queries, mutations and actions over Confect's `WebSocketClient`. */
import { MiddlewareSpec, type Ref } from '@confect/core';
import { WebSocketClient } from '@confect/js';
import { Effect, Predicate, Result, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';

const errorSchemaOf = (ref: Ref.AnyConfect): Schema.Codec<unknown, unknown> => {
  const schemas = [
    ...(Predicate.isUndefined(ref.error) ? [] : [ref.error]),
    ...MiddlewareSpec.errorSchemas(ref.middlewareSpecs),
  ] as ReadonlyArray<Schema.Codec<unknown, unknown>>;
  const [first, ...rest] = schemas;
  if (Predicate.isUndefined(first)) return Schema.Never;
  return rest.length === 0 ? first : Schema.Union(schemas);
};

/** A live query's decoded returns or typed backend error. */
export type LiveResult<Q extends Ref.AnyPublicQuery> = Result.Result<
  Ref.Returns<Q>,
  Ref.Error<Q>
>;

/** Read only the current emission. Never fall back to a previous query's data. */
export const currentResult = <A, E>(
  query: AsyncResult.AsyncResult<Result.Result<A, E>>
) => (AsyncResult.isSuccess(query) ? query.value : null);

/** The `success` Schema for a `Query.StreamService` over `ref`. */
export const liveResult = <Q extends Ref.AnyPublicQuery & Ref.AnyConfect>(
  ref: Q
): Schema.Codec<LiveResult<Q>, unknown> =>
  Schema.Result(ref.returns, errorSchemaOf(ref)) as unknown as Schema.Codec<
    LiveResult<Q>,
    unknown
  >;

const isUntypedFailure = (
  error: unknown
): error is WebSocketClient.WebSocketClientError | Schema.SchemaError =>
  WebSocketClient.WebSocketClientError.is(error) || Schema.isSchemaError(error);

/** Stream handler for a `Query.StreamService`; untyped failures die the stream. */
export const follow = <Q extends Ref.AnyPublicQuery, Args>(
  ref: Q,
  toArgs: (args: Args) => Ref.Args<Q>
) =>
  WebSocketClient.WebSocketClient.useSync(
    (client) =>
      (args: Args): Stream.Stream<LiveResult<Q>> =>
        client
          .reactiveQueryResult(
            ref,
            ...([toArgs(args)] as unknown as Ref.OptionalArgs<Q>)
          )
          .pipe(
            Stream.mapEffect((result): Effect.Effect<LiveResult<Q>> =>
              Result.isSuccess(result) || !isUntypedFailure(result.failure)
                ? Effect.succeed(result as LiveResult<Q>)
                : Effect.die(result.failure)
            )
          )
  );

/** Untyped Convex failure (server error, dropped connection or codec mismatch). */
export class CallFailed extends Schema.TaggedError<CallFailed>()('CallFailed', {
  cause: Schema.Defect(),
}) {}

const typedOrCallFailed = <A, E>(
  effect: Effect.Effect<
    A,
    E | WebSocketClient.WebSocketClientError | Schema.SchemaError
  >
): Effect.Effect<A, Exclude<E, never> | CallFailed> =>
  Effect.mapError(effect, (error) =>
    isUntypedFailure(error) ? new CallFailed({ cause: error }) : (error as E)
  );

/** Runs a public mutation, failing with its typed error or `CallFailed`. */
export const mutation = <M extends Ref.AnyPublicMutation>(
  ref: M,
  ...args: Ref.OptionalArgs<M>
): Effect.Effect<
  Ref.Returns<M>,
  Ref.Error<M> | CallFailed,
  WebSocketClient.WebSocketClient
> =>
  WebSocketClient.WebSocketClient.use((client) =>
    typedOrCallFailed(client.mutation(ref, ...args))
  );

/** Runs a public action, failing with its typed error or `CallFailed`. */
export const action = <A extends Ref.AnyPublicAction>(
  ref: A,
  ...args: Ref.OptionalArgs<A>
): Effect.Effect<
  Ref.Returns<A>,
  Ref.Error<A> | CallFailed,
  WebSocketClient.WebSocketClient
> =>
  WebSocketClient.WebSocketClient.use((client) =>
    typedOrCallFailed(client.action(ref, ...args))
  );
