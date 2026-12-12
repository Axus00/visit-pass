import { Predicate, Schema } from 'effect';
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

export const WorkOSState = UiSchema.TaggedEnum({
  Loading: {},
  SignedOut: {},
  SignedIn: {
    user: SessionUser,
    organizationId: Schema.NullOr(Schema.String),
  },
});
export type WorkOSState = typeof WorkOSState.Type;

/** AuthKit's state plus whether Convex accepted its token (`null` while pending). */
export const SessionState = Schema.Struct({
  workos: WorkOSState,
  convexAuthenticated: Schema.NullOr(Schema.Boolean),
});
export type SessionState = typeof SessionState.Type;

export const initialSessionState: SessionState = {
  workos: WorkOSState.Loading(),
  convexAuthenticated: null,
};

export const isSessionLoading = (session: SessionState): boolean =>
  session.workos._tag === 'Loading' ||
  (session.workos._tag === 'SignedIn' &&
    Predicate.isNull(session.convexAuthenticated));

export const isSessionAuthenticated = (session: SessionState): boolean =>
  session.workos._tag === 'SignedIn' && session.convexAuthenticated === true;

export const isSessionAnonymous = (session: SessionState): boolean =>
  !isSessionLoading(session) && !isSessionAuthenticated(session);

/** Cache scope key (`<userId>:<organizationId>`) while signed in, else `null`. */
export const sessionKey = (session: SessionState): string | null =>
  session.workos._tag === 'SignedIn'
    ? `${session.workos.user.id}:${session.workos.organizationId ?? ''}`
    : null;
