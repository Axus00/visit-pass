import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { UiSchema } from 'effect/ui';

/** The WorkOS user fields the app shows, from authkit-js's `User`. */
export const SessionUser = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
  firstName: Schema.NullOr(Schema.String),
  lastName: Schema.NullOr(Schema.String),
  profilePictureUrl: Schema.NullOr(Schema.String),
  lastSignInAt: Schema.NullOr(Schema.String),
  updatedAt: Schema.String,
});
export type SessionUser = typeof SessionUser.Type;

/**
 * What AuthKit knows, as `useAuth()` reported it: `Loading` until the client
 * has initialised, then the user and active Organization, or `SignedOut`.
 */
export const WorkOSState = UiSchema.TaggedEnum({
  Loading: {},
  SignedOut: {},
  SignedIn: {
    user: SessionUser,
    organizationId: Schema.NullOr(Schema.String),
  },
});
export type WorkOSState = typeof WorkOSState.Type;

/**
 * The whole session: AuthKit's state plus whether Convex accepted its token.
 * `convexAuthenticated` is `null` until Convex answers for the current user and
 * Organization, and again while it re-authenticates after a switch.
 */
export const SessionState = Schema.Struct({
  workos: WorkOSState,
  convexAuthenticated: Schema.NullOr(Schema.Boolean),
});
export type SessionState = typeof SessionState.Type;

export const initialSessionState: SessionState = {
  workos: WorkOSState.Loading(),
  convexAuthenticated: null,
};

/** Loading while AuthKit initialises or Convex has not answered for this session (`useAuthState`). */
export const isSessionLoading = (session: SessionState): boolean =>
  session.workos._tag === 'Loading' ||
  (session.workos._tag === 'SignedIn' &&
    Predicate.isNull(session.convexAuthenticated));

/** Signed in for both AuthKit and Convex (`useAuthState`). */
export const isSessionAuthenticated = (session: SessionState): boolean =>
  session.workos._tag === 'SignedIn' && session.convexAuthenticated === true;

/** Settled and not signed in: what sends a protected page to `/signin`. */
export const isSessionAnonymous = (session: SessionState): boolean =>
  !isSessionLoading(session) && !isSessionAuthenticated(session);

/**
 * Identifies whose data the app may show: `<userId>:<organizationId>` while
 * signed in, `null` otherwise. Query caches are keyed by it, so another user
 * or Organization never sees this one's results.
 */
export const sessionKey = (session: SessionState): string | null =>
  session.workos._tag === 'SignedIn'
    ? `${session.workos.user.id}:${session.workos.organizationId ?? ''}`
    : null;

/** The signed-in user, or `null`. */
export const sessionUser = (session: SessionState): SessionUser | null =>
  session.workos._tag === 'SignedIn' ? session.workos.user : null;

/** The active Organization (the session's Unidad residencial), or `null`. */
export const sessionOrganizationId = (session: SessionState): string | null =>
  session.workos._tag === 'SignedIn' ? session.workos.organizationId : null;
