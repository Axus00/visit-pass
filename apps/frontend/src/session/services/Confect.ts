/**
 * Typed Convex reads and writes over the session's `WebSocketClient`, shaped
 * for `effect/ui` queries and Commands.
 *
 * - A live query's value is a `Result` of the ref's returns and its declared
 *   error (middleware errors included), so a typed failure such as
 *   `RoleRequiredError` is data the view shows, and the subscription stays
 *   open for the next update, as `@confect/react`'s `useQuery` did.
 * - Anything else (a server bug, a lost connection, a codec mismatch) is a
 *   defect: the query's result is an `AsyncResult.Failure`, which a page shows
 *   as the route error screen, where the React app's error boundary did.
 * - A mutation or action fails with the ref's typed error, or `CallFailed`
 *   for anything untyped, so a Command can toast either.
 *
 * Declare one `Query.StreamService` per ref in the slice that reads it:
 *
 * ```ts
 * export class MyAccess extends Query.StreamService<MyAccess>()(
 *   'memberships/MyAccess',
 *   { success: liveResult(refs.public.memberships.myAccess) }
 * ) {
 *   static readonly layer = this.toLayer(
 *     follow(refs.public.memberships.myAccess, () => ({}))
 *   );
 * }
 * ```
 *
 * The signed-in area gives every session (user and Organization) its own query
 * cache, so a result never outlives the session that read it.
 */
import { MiddlewareSpec, type Ref } from '@confect/core';
import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';

/** The ref's declared error codec: its own `error` and its middlewares', or `Never`. */
const errorSchemaOf = (ref: Ref.AnyConfect): Schema.Codec<unknown, unknown> => {
  const schemas = [
    ...(Predicate.isUndefined(ref.error) ? [] : [ref.error]),
    ...MiddlewareSpec.errorSchemas(ref.middlewareSpecs),
  ] as ReadonlyArray<Schema.Codec<unknown, unknown>>;
  const [first, ...rest] = schemas;
  if (Predicate.isUndefined(first)) return Schema.Never;
  if (rest.length === 0) return first;
  return Schema.Union(schemas);
};

/** A live query's value: the decoded returns, or the ref's typed error. */
export type LiveResult<Q extends Ref.AnyPublicQuery> = Result.Result<
  Ref.Returns<Q>,
  Ref.Error<Q>
>;

/** The `success` Schema of a stream query over `ref`. */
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

/**
 * The stream function of a stream query over `ref`: each pushed value, or
 * typed failure, as a `Result`. Untyped failures end it as a defect.
 */
export const follow = <Q extends Ref.AnyPublicQuery, Args>(
  ref: Q,
  toArgs: (args: Args) => Ref.Args<Q>
) =>
  Effect.map(
    WebSocketClient.WebSocketClient,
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

/** A Convex call failed with no typed error: a server bug, a dropped connection or a codec mismatch. */
export class CallFailed extends Schema.TaggedError<CallFailed>()('CallFailed', {
  cause: Schema.Defect(),
}) {}

const typedOrCallFailed = <A, E>(
  effect: Effect.Effect<
    A,
    E | WebSocketClient.WebSocketClientError | Schema.SchemaError
  >
): Effect.Effect<A, Exclude<E, never> | CallFailed> =>
  effect.pipe(
    Effect.mapError((error) =>
      isUntypedFailure(error) ? new CallFailed({ cause: error }) : (error as E)
    )
  );

/** Runs a public mutation: its returns, its typed error, or `CallFailed`. */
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

/** Runs a public action: its returns, its typed error, or `CallFailed`. */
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
