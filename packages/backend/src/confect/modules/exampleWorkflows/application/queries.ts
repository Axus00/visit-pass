import * as Effect from 'effect/Effect';

import type { Id } from '#convex/_generated/dataModel';

import { DatabaseReader } from '../../../_generated/services';
import exampleWorkflowRunsTable from '../../../_generated/tables/exampleWorkflowRuns';

// -*******************************************************************************-
// API
// -*******************************************************************************-

export const getOneRunByIdOrDie = Effect.fn(
  'ExampleWorkflows.getOneRunByIdOrDie'
)(function* (runId: Id<'exampleWorkflowRuns'>) {
  const reader = yield* DatabaseReader;

  return yield* reader
    .table(exampleWorkflowRunsTable)
    .get(runId)
    .pipe(
      Effect.catchTags({
        GetByIdFailure: Effect.die,
        DocumentDecodeError: Effect.die,
      })
    );
});
