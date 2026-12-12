/**
 * The memberships slice: what the Administrador workspace and the access
 * screens draw from it. The app provides `MembershipsFeaturesLive` beside the
 * workspace, which renders the Membresías panel and Inicio's invite dialog
 * through their `Feature.Service` contracts; the access screens draw
 * `PendingInvitations` directly.
 */
import * as Layer from 'effect/Layer';

import { InviteMembershipDialog } from '#memberships/components/InviteMembership';
import { MembershipsPanel } from '#memberships/components/MembershipsPanel';
import {
  InviteMembershipDialogFeature,
  MembershipsPanelFeature,
} from '#shell/workspace/WorkspaceFeatures';

export { InviteMembershipDialog } from '#memberships/components/InviteMembership';
export { MembershipsPanel } from '#memberships/components/MembershipsPanel';
export { PendingInvitations } from '#memberships/components/PendingInvitations';
export { MembershipList } from '#memberships/queries/MembershipList';

/** The Membresías panel and the invite dialog, for the workspace's contracts. */
export const MembershipsFeaturesLive = Layer.mergeAll(
  MembershipsPanelFeature.toLayer(MembershipsPanel),
  InviteMembershipDialogFeature.toLayer(InviteMembershipDialog)
);
