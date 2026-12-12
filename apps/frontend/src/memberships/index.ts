import { Layer } from 'effect';

import { InviteMembershipDialog } from '#memberships/components/InviteMembership';
import { MembershipsPanel } from '#memberships/components/MembershipsPanel';
import { PendingInvitations } from '#memberships/components/PendingInvitations';
import {
  InviteMembershipDialogFeature,
  MembershipsPanelFeature,
  PendingInvitationsFeature,
} from '#shell/workspace/WorkspaceFeatures';

export { InviteMembershipDialog } from '#memberships/components/InviteMembership';
export { MembershipsPanel } from '#memberships/components/MembershipsPanel';
export { PendingInvitations } from '#memberships/components/PendingInvitations';
export { MembershipList } from '#memberships/queries/MembershipList';

/** The Membresías panel and invite dialog for workspace feature slots. */
export const MembershipsFeaturesLive = Layer.mergeAll(
  PendingInvitationsFeature.toLayer(PendingInvitations),
  MembershipsPanelFeature.toLayer(MembershipsPanel),
  InviteMembershipDialogFeature.toLayer(InviteMembershipDialog)
);
