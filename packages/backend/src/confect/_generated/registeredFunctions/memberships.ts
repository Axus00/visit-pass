import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../memberships.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../memberships.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["myAccess"]: RegisteredConvexFunction.register({ ...definitions["myAccess"], handler: forward(definitions["myAccess"].handler) }),
["accept"]: RegisteredConvexFunction.register({ ...definitions["accept"], handler: forward(definitions["accept"].handler) }),
["reject"]: RegisteredConvexFunction.register({ ...definitions["reject"], handler: forward(definitions["reject"].handler) }),
["ensureUnitAccess"]: RegisteredConvexFunction.register({ ...definitions["ensureUnitAccess"], handler: forward(definitions["ensureUnitAccess"].handler) }),
["list"]: RegisteredConvexFunction.register({ ...definitions["list"], handler: forward(definitions["list"].handler) }),
["invite"]: RegisteredConvexFunction.register({ ...definitions["invite"], handler: forward(definitions["invite"].handler) }),
["resendInvitation"]: RegisteredConvexFunction.register({ ...definitions["resendInvitation"], handler: forward(definitions["resendInvitation"].handler) }),
["withdrawInvitation"]: RegisteredConvexFunction.register({ ...definitions["withdrawInvitation"], handler: forward(definitions["withdrawInvitation"].handler) }),
["revoke"]: RegisteredConvexFunction.register({ ...definitions["revoke"], handler: forward(definitions["revoke"].handler) }),
["updateOccupancyType"]: RegisteredConvexFunction.register({ ...definitions["updateOccupancyType"], handler: forward(definitions["updateOccupancyType"].handler) }),
["getUnitAccessTarget"]: RegisteredConvexFunction.register({ ...definitions["getUnitAccessTarget"], handler: forward(definitions["getUnitAccessTarget"].handler) }),
["syncUnitAccess"]: RegisteredConvexFunction.register({ ...definitions["syncUnitAccess"], handler: forward(definitions["syncUnitAccess"].handler) }),
["handleExternalMembershipChange"]: RegisteredConvexFunction.register({ ...definitions["handleExternalMembershipChange"], handler: forward(definitions["handleExternalMembershipChange"].handler) }),
["getInvitationDeliveryTarget"]: RegisteredConvexFunction.register({ ...definitions["getInvitationDeliveryTarget"], handler: forward(definitions["getInvitationDeliveryTarget"].handler) }),
["prepareExternalInvitation"]: RegisteredConvexFunction.register({ ...definitions["prepareExternalInvitation"], handler: forward(definitions["prepareExternalInvitation"].handler) }),
["recordExternalInvitation"]: RegisteredConvexFunction.register({ ...definitions["recordExternalInvitation"], handler: forward(definitions["recordExternalInvitation"].handler) }),
["terminalizeInvitationDelivery"]: RegisteredConvexFunction.register({ ...definitions["terminalizeInvitationDelivery"], handler: forward(definitions["terminalizeInvitationDelivery"].handler) }),
["releaseExternalInvitation"]: RegisteredConvexFunction.register({ ...definitions["releaseExternalInvitation"], handler: forward(definitions["releaseExternalInvitation"].handler) }),
["detachExternalInvitation"]: RegisteredConvexFunction.register({ ...definitions["detachExternalInvitation"], handler: forward(definitions["detachExternalInvitation"].handler) }),
["invitationDeliveryWorkflow"]: definitions["invitationDeliveryWorkflow"].handler,
["startInvitationDelivery"]: definitions["startInvitationDelivery"].handler,
["handleInvitationDeliveryComplete"]: definitions["handleInvitationDeliveryComplete"].handler,
["sendInvitationEmail"]: definitions["sendInvitationEmail"].handler,
} as RegisteredFunctions.FromGroupSpec<typeof import("../../memberships.spec")["default"]>;
