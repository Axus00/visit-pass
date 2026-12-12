/**
 * The memberships slice: what the Administrador workspace and the access
 * screens draw from it. The app provides `MembershipsFeaturesLive` beside the
 * workspace, which renders the Membresías panel and Inicio's invite dialog
 * through their `Feature.Service` contracts; the access screens draw
 * `PendingInvitations` directly.
 */
import * as Layer from 'effect/Layer';

import {
  InviteMembershipDialogFeature,
  MembershipsPanelFeature,
} from '#shell/workspace/WorkspaceFeatures';

import { InviteMembershipDialog } from './components/InviteMembership.ts';
import { MembershipsPanel } from './components/MembershipsPanel.ts';

export { InviteMembershipDialog } from './components/InviteMembership.ts';
export { MembershipsPanel } from './components/MembershipsPanel.ts';
export { PendingInvitations } from './components/PendingInvitations.ts';
export { minuteClock } from './domain/MinuteClock.ts';
export { MembershipList } from './queries/MembershipList.ts';

/** The Membresías panel and the invite dialog, for the workspace's contracts. */
export const MembershipsFeaturesLive = Layer.mergeAll(
  MembershipsPanelFeature.toLayer(MembershipsPanel),
  InviteMembershipDialogFeature.toLayer(InviteMembershipDialog)
);
