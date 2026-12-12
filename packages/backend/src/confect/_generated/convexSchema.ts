import { defineSchema as defineSchema_ } from "convex/server";
import { Table as Table_ } from "@confect/server";

import apartmentsTable from "./tables/apartments";
import exampleWorkflowRunsTable from "./tables/exampleWorkflowRuns";
import membershipsTable from "./tables/memberships";
import residentialUnitsTable from "./tables/residentialUnits";
import usersTable from "./tables/users";

/**
 * Convex schema containing the validators and indexes for every application table.
 * Use it for deployment or pass it to the test backend.
 *
 * **Gotchas**
 *
 * Importing this module constructs every table's deployment definition. Import
 * individual handles from `_generated/tables` in function implementations.
 *
 * @category schemas
 */
export default defineSchema_({
  apartments: Table_.tableDefinition(apartmentsTable),
  exampleWorkflowRuns: Table_.tableDefinition(exampleWorkflowRunsTable),
  memberships: Table_.tableDefinition(membershipsTable),
  residentialUnits: Table_.tableDefinition(residentialUnitsTable),
  users: Table_.tableDefinition(usersTable),
});
