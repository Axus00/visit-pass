/**
 * The apartments slice: what the Administrador workspace draws from it. The
 * app provides `ApartmentsFeaturesLive` beside the workspace, which renders
 * the Apartamentos and Ajustes sections and Inicio's "Agregar Apartamento"
 * dialog through their `Feature.Service` contracts.
 */
import * as Layer from 'effect/Layer';

import {
  ApartmentFormDialogFeature,
  ApartmentsPanelFeature,
  UnitSettingsPanelFeature,
} from '#shell/workspace/WorkspaceFeatures';

import { NewApartmentDialog } from './components/ApartmentFormDialog.ts';
import { ApartmentsPanel } from './components/ApartmentsPanel.ts';
import { UnitSettingsPanel } from './components/UnitSettingsPanel.ts';

export { ApartmentFormDialog } from './components/ApartmentFormDialog.ts';
export { ApartmentsPanel } from './components/ApartmentsPanel.ts';
export { UnitSettingsPanel } from './components/UnitSettingsPanel.ts';
export { ApartmentList } from './queries/ApartmentList.ts';

/** The Apartamentos and Ajustes sections and the new Apartamento dialog, for the workspace's contracts. */
export const ApartmentsFeaturesLive = Layer.mergeAll(
  ApartmentsPanelFeature.toLayer(ApartmentsPanel),
  UnitSettingsPanelFeature.toLayer(UnitSettingsPanel),
  ApartmentFormDialogFeature.toLayer(NewApartmentDialog)
);
