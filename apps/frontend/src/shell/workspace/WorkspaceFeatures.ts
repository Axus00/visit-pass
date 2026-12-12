import { Schema } from 'effect';
import { Feature, UiSchema } from 'effect/ui';

import { Id } from '@repo/backend/id';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

const { GroupingWord } = ResidentialUnitsShared;

/** Event emitted by workspace dialogs when dismissed or finished. */
export const WorkspaceDialogEvents = UiSchema.TaggedEnum({ Closed: {} });

export class PendingInvitationsFeature extends Feature.Service<PendingInvitationsFeature>()(
  'PendingInvitations',
  {
    props: Schema.Struct({
      invitations: Schema.Array(MembershipsShared.PendingInvitation),
    }),
  }
) {}

export class MembershipsPanelFeature extends Feature.Service<MembershipsPanelFeature>()(
  'MembershipsPanel',
  {
    props: Schema.Struct({
      groupingWord: GroupingWord,
      ownMembershipIds: Schema.Array(Id('memberships')),
      mobile: Schema.Boolean,
    }),
  }
) {}

export class ApartmentsPanelFeature extends Feature.Service<ApartmentsPanelFeature>()(
  'ApartmentsPanel',
  {
    props: Schema.Struct({
      groupingWord: GroupingWord,
      mobile: Schema.Boolean,
    }),
  }
) {}

export class UnitSettingsPanelFeature extends Feature.Service<UnitSettingsPanelFeature>()(
  'UnitSettingsPanel',
  { props: Schema.Struct({ groupingWord: GroupingWord }) }
) {}

export class InviteMembershipDialogFeature extends Feature.Service<InviteMembershipDialogFeature>()(
  'InviteMembershipDialog',
  {
    props: Schema.Struct({
      open: Schema.Boolean,
      apartments: Schema.Array(ApartmentsShared.ApartmentsDocSchema),
      groupingWord: GroupingWord,
      mobile: Schema.Boolean,
    }),
    events: WorkspaceDialogEvents,
  }
) {}

export class ApartmentFormDialogFeature extends Feature.Service<ApartmentFormDialogFeature>()(
  'ApartmentFormDialog',
  {
    props: Schema.Struct({
      open: Schema.Boolean,
      groupingWord: GroupingWord,
      mobile: Schema.Boolean,
    }),
    events: WorkspaceDialogEvents,
  }
) {}
