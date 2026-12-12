import { GroupSpec as GroupSpec_, Spec } from "@confect/core";
import apartmentsSpec from "../apartments.spec";
import developmentSeederSpec from "../developmentSeeder.spec";
import exampleWorkflowsSpec from "../exampleWorkflows.spec";
import membershipsSpec from "../memberships.spec";
import residentialUnitsSpec from "../residentialUnits.spec";
import usersSpec from "../users.spec";
import workosAuthSpec from "../workosAuth.spec";

/**
 * Function contract for the application, assembled from its group specs. Use it
 * to inspect the complete function tree without loading handler implementations
 * or evaluating the functions' schema factories.
 *
 * @category models
 */
const spec: Spec.Spec<{
  readonly apartments: GroupSpec_.NamedAt<typeof apartmentsSpec, "apartments">;
  readonly developmentSeeder: GroupSpec_.NamedAt<typeof developmentSeederSpec, "developmentSeeder">;
  readonly exampleWorkflows: GroupSpec_.NamedAt<typeof exampleWorkflowsSpec, "exampleWorkflows">;
  readonly memberships: GroupSpec_.NamedAt<typeof membershipsSpec, "memberships">;
  readonly residentialUnits: GroupSpec_.NamedAt<typeof residentialUnitsSpec, "residentialUnits">;
  readonly users: GroupSpec_.NamedAt<typeof usersSpec, "users">;
  readonly workosAuth: GroupSpec_.NamedAt<typeof workosAuthSpec, "workosAuth">;
}> = Spec.fromGroups({
  ["apartments"]: apartmentsSpec,
  ["developmentSeeder"]: developmentSeederSpec,
  ["exampleWorkflows"]: exampleWorkflowsSpec,
  ["memberships"]: membershipsSpec,
  ["residentialUnits"]: residentialUnitsSpec,
  ["users"]: usersSpec,
  ["workosAuth"]: workosAuthSpec,
}) as typeof spec;

export default spec;
