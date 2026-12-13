/** PROTOTYPE (throwaway): model and messages of `/sandbox/prototype-turnos-admin`. */
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

import { Turno } from './turnosPrototypeData.ts';

export const VARIANTS = [
  { key: 'A', name: 'Tabla del mockup' },
  { key: 'B', name: 'Lista y detalle' },
  { key: 'C', name: 'Línea de tiempo' },
] as const;

export const Section = Schema.Literals([
  'home',
  'turnos',
  'memberships',
  'apartments',
  'settings',
]);
export type Section = typeof Section.Type;

export const TurnosPrototypeModel = Schema.Struct({
  section: Section,
  turnos: Schema.Array(Turno),
  selectedId: Schema.NullOr(Schema.String),
  detailOpen: Schema.Boolean,
  portero: Schema.String,
  period: Schema.String,
  date: Schema.String,
  day: Schema.String,
  page: Schema.Finite,
  expanded: Schema.Array(Schema.String),
  flash: Schema.NullOr(Schema.String),
  flashId: Schema.Finite,
  desktop: Schema.Boolean,
});
export type TurnosPrototypeModel = typeof TurnosPrototypeModel.Type;

export const Msg = UiSchema.TaggedEnum({
  SelectedSection: { value: Section },
  PickedTurno: { id: Schema.String },
  ClosedDetail: {},
  PickedPortero: { value: Schema.String },
  PickedPeriod: { value: Schema.String },
  ChangedDate: { value: Schema.String },
  ChangedDay: { value: Schema.String },
  SteppedDay: { delta: Schema.Finite },
  ChangedPage: { page: Schema.Finite },
  ClickedDownload: { id: Schema.String },
  ClickedResend: { id: Schema.String },
  SettledResend: { id: Schema.String, sendId: Schema.String },
  SettledDelivery: { id: Schema.String, sendId: Schema.String },
  ClearedFlash: { flashId: Schema.Finite },
  ToggledExpanded: { id: Schema.String },
  CycledVariant: { delta: Schema.Finite },
  PressedKey: { key: Schema.String },
  ChangedDesktop: { desktop: Schema.Boolean },
});
export type Msg = typeof Msg.Type;

/** What every variant view receives. */
export interface VariantContext {
  readonly model: TurnosPrototypeModel;
  readonly mobile: boolean;
}
