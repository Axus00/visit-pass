/**
 * Test-only stand-ins for the Convex client and the root's `Toaster`, for
 * Plays of the memberships components. Tests import it; the app never does.
 */
import { Ref } from '@confect/core';
import { WebSocketClient } from '@confect/js';
import * as Context from 'effect/Context';
import * as Deferred from 'effect/Deferred';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';
import { Toaster } from 'effect/ui/kit';

/** A call the app made: the Convex function's name and its encoded args. */
export interface RecordedCall {
  readonly name: string;
  readonly args: unknown;
}

/** A toast the app posted. */
export interface RecordedToast {
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly description: string | undefined;
}

/** A call's answer: its success value, or the typed backend error it fails with. */
type Answer = Effect.Effect<unknown, Error>;

/** Drives the fake backend and reads what the app did. */
export class FakeConvex extends Context.Service<
  FakeConvex,
  {
    /** Pushes a live query's next value, typed failure included. */
    readonly push: (
      name: string,
      value: Result.Result<unknown, unknown>
    ) => Effect.Effect<void>;
    /** The next calls to `name` answer with `answer` (a success or a typed failure). */
    readonly answer: (name: string, answer: Answer) => void;
    /** Calls to `name` wait until `release(name)`. */
    readonly hold: (name: string) => Effect.Effect<void>;
    readonly release: (name: string) => Effect.Effect<void>;
    readonly calls: () => ReadonlyArray<RecordedCall>;
    readonly toasts: () => ReadonlyArray<RecordedToast>;
  }
>()('test/FakeConvex') {}

/** `FakeConvex`, the `WebSocketClient` it answers for, and a recording `Toaster`. */
export const fakeConvexLayer = Layer.effectContext(
  Effect.sync(() => {
    const queries = new Map<
      string,
      SubscriptionRef.SubscriptionRef<Result.Result<unknown, unknown> | null>
    >();
    const answers = new Map<string, Answer>();
    const holds = new Map<string, Deferred.Deferred<void>>();
    const calls: Array<RecordedCall> = [];
    const toasts: Array<RecordedToast> = [];

    const queryRef = (name: string) =>
      Effect.gen(function* () {
        const existing = queries.get(name);
        if (Predicate.isNotUndefined(existing)) return existing;
        const created = yield* SubscriptionRef.make<Result.Result<
          unknown,
          unknown
        > | null>(null);
        queries.set(name, created);
        return created;
      });

    const call = (ref: Ref.Any, args: unknown) =>
      Effect.gen(function* () {
        const name = Ref.getConvexFunctionName(ref);
        calls.push({ name, args });
        const held = holds.get(name);
        if (Predicate.isNotUndefined(held)) yield* Deferred.await(held);
        return yield* answers.get(name) ?? Effect.succeed(null);
      });

    const client = {
      url: 'https://test.convex.cloud',
      setAuth: () => Effect.void,
      mutation: (ref: Ref.Any, args: unknown) => call(ref, args),
      action: (ref: Ref.Any, args: unknown) => call(ref, args),
      reactiveQueryResult: (ref: Ref.Any) =>
        Stream.unwrap(
          Effect.map(queryRef(Ref.getConvexFunctionName(ref)), (state) =>
            SubscriptionRef.changes(state).pipe(
              Stream.filter((value) => Predicate.isNotNull(value))
            )
          )
        ),
    } as unknown as WebSocketClient.WebSocketClient;

    const toaster = Toaster.of({
      add: (toast) =>
        Effect.sync(() => {
          toasts.push({
            type: toast.type,
            title: toast.title,
            description: toast.description,
          });
        }),
      update: () => Effect.void,
      close: () => Effect.void,
      requests: Stream.never,
    });

    const fake = FakeConvex.of({
      push: (name, value) =>
        Effect.flatMap(queryRef(name), (state) =>
          SubscriptionRef.set(state, value)
        ),
      answer: (name, answer) => {
        answers.set(name, answer);
      },
      hold: (name) =>
        Effect.map(Deferred.make<void>(), (deferred) => {
          holds.set(name, deferred);
        }),
      release: (name) =>
        Effect.suspend(() => {
          const held = holds.get(name);
          holds.delete(name);
          return Predicate.isUndefined(held)
            ? Effect.void
            : Deferred.succeed(held, undefined).pipe(Effect.asVoid);
        }),
      calls: () => [...calls],
      toasts: () => [...toasts],
    });

    return Context.make(WebSocketClient.WebSocketClient, client).pipe(
      Context.add(Toaster, toaster),
      Context.add(FakeConvex, fake)
    );
  })
);
