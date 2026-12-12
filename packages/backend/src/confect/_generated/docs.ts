import type { Document } from "@confect/server";
import type schemaDefinition from "./schema";

/**
 * Decoded document from `apartments`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type ApartmentsDoc = Document.Document<typeof schemaDefinition, "apartments">;
/**
 * Decoded document from `exampleWorkflowRuns`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type ExampleWorkflowRunsDoc = Document.Document<typeof schemaDefinition, "exampleWorkflowRuns">;
/**
 * Decoded document from `memberships`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type MembershipsDoc = Document.Document<typeof schemaDefinition, "memberships">;
/**
 * Decoded document from `residentialUnits`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type ResidentialUnitsDoc = Document.Document<typeof schemaDefinition, "residentialUnits">;
/**
 * Decoded document from `users`, including the system fields `_id` and
 * `_creationTime`.
 *
 * @category models
 */
export type UsersDoc = Document.Document<typeof schemaDefinition, "users">;

/**
 * Map from application table names to the decoded document types returned by the
 * database services. System tables are not included.
 *
 * @category models
 */
export interface Docs {
  apartments: ApartmentsDoc;
  exampleWorkflowRuns: ExampleWorkflowRunsDoc;
  memberships: MembershipsDoc;
  residentialUnits: ResidentialUnitsDoc;
  users: UsersDoc;
}
