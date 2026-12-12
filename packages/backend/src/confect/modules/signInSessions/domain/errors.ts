import * as Schema from 'effect/Schema';

/** WorkOS could not be reached, timed out, or failed outside its API. */
export class WorkOSUnreachableError extends Schema.TaggedError<WorkOSUnreachableError>()(
  'SignInSessions/WorkOSUnreachableError',
  { cause: Schema.Defect() }
) {}
