/**
 * Renderer-independent fixture protocol for the Visit Pass screenshot and flow
 * tests. It describes what the browser receives from the two boundaries that
 * leave the app, WorkOS AuthKit and Confect, in decoded and typed form. A
 * renderer adapter (React today, Effect UI after the migration) maps these
 * values onto its own hooks or services and never owns any data itself.
 *
 * Test-only. Loaded exclusively by the fixture Vite configs under
 * `tools/effect-ui/*`, which refuse to build outside `--mode fixture`.
 */
import type * as Ref from '@confect/core/Ref';

import type refs from '@repo/backend/refs';

type PublicRefs = (typeof refs)['public'];

/** `group:function`, the Convex function name Confect gives every public ref. */
export type FunctionName = {
  [Group in keyof PublicRefs & string]: {
    [Fn in keyof PublicRefs[Group] & string]: `${Group}:${Fn}`;
  }[keyof PublicRefs[Group] & string];
}[keyof PublicRefs & string];

export type RefOf<Name extends FunctionName> =
  Name extends `${infer Group}:${infer Fn}`
    ? Group extends keyof PublicRefs
      ? Fn extends keyof PublicRefs[Group]
        ? PublicRefs[Group][Fn]
        : never
      : never
    : never;

type FunctionTypeOf<Name extends FunctionName> = Ref.GetFunctionType<
  RefOf<Name>
>;

export type QueryName = {
  [Name in FunctionName]: FunctionTypeOf<Name> extends 'query' ? Name : never;
}[FunctionName];

export type CallName = Exclude<FunctionName, QueryName>;

/** What a subscription currently reports. `Defect` throws, like an untyped server error. */
export type QueryState<Name extends QueryName> =
  | { readonly _tag: 'Loading' }
  | { readonly _tag: 'Success'; readonly value: Ref.Returns<RefOf<Name>> }
  | { readonly _tag: 'Failure'; readonly error: Ref.Error<RefOf<Name>> }
  | { readonly _tag: 'Defect'; readonly message: string };

/** How a mutation or action answers. `Defect` rejects the promise. */
export type CallOutcome<Name extends CallName> =
  | { readonly _tag: 'Success'; readonly value: Ref.Returns<RefOf<Name>> }
  | { readonly _tag: 'Failure'; readonly error: Ref.Error<RefOf<Name>> }
  | { readonly _tag: 'Defect'; readonly message: string };

export type FixtureUser = {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly firstName: string | null;
  readonly lastName: string | null;
  /** Always null: no remote image ever loads in a capture. */
  readonly profilePictureUrl: null;
};

/** The WorkOS session as AuthKit reports it. */
export type FixtureSession =
  | { readonly _tag: 'Loading' }
  | { readonly _tag: 'SignedOut' }
  | {
      readonly _tag: 'SignedIn';
      readonly user: FixtureUser;
      /** The organization the access token is scoped to. */
      readonly organizationId: string | null;
    };

export type FixtureWorld = {
  readonly session: FixtureSession;
  readonly queries: { readonly [Name in QueryName]?: QueryState<Name> };
  /** Calls absent here answer with `defaultOutcomes`. */
  readonly outcomes?: { readonly [Name in CallName]?: CallOutcome<Name> };
  /** Typed failures a flow test can arm with `failNext(name)`. */
  readonly failures?: {
    readonly [Name in CallName]?: Ref.Error<RefOf<Name>>;
  };
};

/** One entry per boundary call, in order, for flow assertions. */
export type FixtureCall = {
  readonly kind: 'call' | 'auth';
  readonly name: string;
  readonly args: unknown;
};

/**
 * The handle flow tests reach through `window.__visitPassFixture`. Only JSON
 * crosses the Playwright boundary, so typed failures are armed by name.
 */
export interface FixtureControl {
  readonly world: string;
  readonly calls: ReadonlyArray<FixtureCall>;
  /** Calls to `name` stay pending until `release(name)`. */
  hold(name: CallName): void;
  release(name: CallName): void;
  /** The next call to `name` fails with the world's preset typed failure. */
  failNext(name: CallName): void;
  pendingCount(): number;
}

export const FIXTURE_GLOBAL = '__visitPassFixture';
export const FIXTURE_WORLD_GLOBAL = '__VISIT_PASS_FIXTURE_WORLD__';
