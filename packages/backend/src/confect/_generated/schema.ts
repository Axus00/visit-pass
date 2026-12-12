import { DatabaseSchema as DatabaseSchema_ } from "@confect/server";

import apartmentsTable from "./tables/apartments";
import exampleWorkflowRunsTable from "./tables/exampleWorkflowRuns";
import membershipsTable from "./tables/memberships";
import residentialUnitsTable from "./tables/residentialUnits";
import usersTable from "./tables/users";

/**
 * Registry of all application table handles. Import its type when a service or
 * helper needs the full database model.
 *
 * **Gotchas**
 *
 * A value import loads every table module. In handlers, import individual handles
 * from `_generated/tables` instead.
 *
 * @category schemas
 */
const databaseSchema: DatabaseSchema_.DatabaseSchema<{
  readonly apartments: typeof apartmentsTable;
  readonly exampleWorkflowRuns: typeof exampleWorkflowRunsTable;
  readonly memberships: typeof membershipsTable;
  readonly residentialUnits: typeof residentialUnitsTable;
  readonly users: typeof usersTable;
}> = DatabaseSchema_.make({
  apartments: apartmentsTable,
  exampleWorkflowRuns: exampleWorkflowRunsTable,
  memberships: membershipsTable,
  residentialUnits: residentialUnitsTable,
  users: usersTable,
});

export default databaseSchema;
