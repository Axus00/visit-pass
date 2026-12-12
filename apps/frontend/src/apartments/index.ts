import { Layer } from 'effect';

import { ApartmentFormDialog } from '#apartments/components/ApartmentFormDialog';
import { ApartmentsPanel } from '#apartments/components/ApartmentsPanel';
import { UnitSettingsPanel } from '#apartments/components/UnitSettingsPanel';
import {
  ApartmentFormDialogFeature,
  ApartmentsPanelFeature,
  UnitSettingsPanelFeature,
} from '#shell/workspace/WorkspaceFeatures';

export { ApartmentFormDialog } from '#apartments/components/ApartmentFormDialog';
export { ApartmentsPanel } from '#apartments/components/ApartmentsPanel';
export { UnitSettingsPanel } from '#apartments/components/UnitSettingsPanel';
export { ApartmentList } from '#apartments/queries/ApartmentList';

/** The Apartamentos and Ajustes sections and the new Apartamento dialog, for the workspace's contracts. */
export const ApartmentsFeaturesLive = Layer.mergeAll(
  ApartmentsPanelFeature.toLayer(ApartmentsPanel),
  UnitSettingsPanelFeature.toLayer(UnitSettingsPanel),
  ApartmentFormDialogFeature.toLayer(ApartmentFormDialog)
);
