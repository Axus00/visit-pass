/**
 * The Administrador workspace's sections and dialogs that other slices own,
 * as `Feature.Service` contracts. The workspace frame and the Inicio overview
 * render them by contract; the app provides each one with the slice's
 * component (`MembershipsPanelFeature.toLayer(MembershipsPanel)`), and a test
 * provides a stand-in.
 *
 * - Membresías (memberships slice): the panel, and the invite dialog that
 *   Inicio's "Invitar persona" opens.
 * - Apartamentos and Ajustes (apartments slice): the panels, and the new
 *   Apartamento dialog that Inicio's "Agregar Apartamento" opens.
 *
 * `mobile` is the `(max-width: 767px)` viewport: dialogs draw as a bottom
 * Sheet there. A dialog emits `Closed` once it is dismissed or done.
 */
import * as Schema from 'effect/Schema';
import { Feature, UiSchema } from 'effect/ui';

import { Id } from '@repo/backend/id';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

/** What a workspace dialog reports to the frame that opened it. */
export const WorkspaceDialogEvents = UiSchema.TaggedEnum({ Closed: {} });

/** The Membresías section: filters, the list and its actions. */
export class MembershipsPanelFeature extends Feature.Service<MembershipsPanelFeature>()(
  'MembershipsPanel',
  {
    props: Schema.Struct({
      groupingWord: ResidentialUnitsShared.GroupingWord,
      /** The signed-in Administrador's own Membresías, which get "Tú" and no Revocar. */
      ownMembershipIds: Schema.Array(Id('memberships')),
      mobile: Schema.Boolean,
    }),
  }
) {}

/** The Apartamentos section: totals, Agrupaciones and their Apartamentos. */
export class ApartmentsPanelFeature extends Feature.Service<ApartmentsPanelFeature>()(
  'ApartmentsPanel',
  {
    props: Schema.Struct({
      groupingWord: ResidentialUnitsShared.GroupingWord,
      mobile: Schema.Boolean,
    }),
  }
) {}

/** The Ajustes section: the unit's word for its Agrupaciones. */
export class UnitSettingsPanelFeature extends Feature.Service<UnitSettingsPanelFeature>()(
  'UnitSettingsPanel',
  {
    props: Schema.Struct({
      groupingWord: ResidentialUnitsShared.GroupingWord,
    }),
  }
) {}

/** "Invitar persona", shown while `open`; it plays its exit when `open` turns false. */
export class InviteMembershipDialogFeature extends Feature.Service<InviteMembershipDialogFeature>()(
  'InviteMembershipDialog',
  {
    props: Schema.Struct({
      open: Schema.Boolean,
      apartments: Schema.Array(ApartmentsShared.ApartmentsDocSchema),
      groupingWord: ResidentialUnitsShared.GroupingWord,
      mobile: Schema.Boolean,
    }),
    events: WorkspaceDialogEvents,
  }
) {}

/** "Agregar Apartamento" with no Agrupación chosen, open from the moment it is drawn. */
export class ApartmentFormDialogFeature extends Feature.Service<ApartmentFormDialogFeature>()(
  'ApartmentFormDialog',
  {
    props: Schema.Struct({
      groupingWord: ResidentialUnitsShared.GroupingWord,
      mobile: Schema.Boolean,
    }),
    events: WorkspaceDialogEvents,
  }
) {}
