/** PROTOTYPE (throwaway): model and messages of `/sandbox/prototype-editar-autorizacion`. */
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

import { Authorization, Draft } from './editPrototypeData.ts';

export const VARIANTS = [
  { key: 'A', name: 'Misma hoja, campos bloqueados' },
  { key: 'B', name: 'Ficha de la Autorización' },
  { key: 'C', name: 'Acciones guiadas' },
  { key: 'D', name: 'A con el menú y quitar de C' },
] as const;

export const Tab = Schema.Literals(['hoy', 'historial', 'favoritos']);
export type Tab = typeof Tab.Type;

export const Confirm = Schema.Struct({
  kind: Schema.Literals(['cancel', 'remove']),
  authId: Schema.String,
  passId: Schema.NullOr(Schema.String),
});
export type Confirm = typeof Confirm.Type;

/** The Enviar / Enviado list shown after adding guests or moving the date. */
export const SendList = Schema.Struct({
  authId: Schema.String,
  passIds: Schema.Array(Schema.String),
  reason: Schema.Literals(['new', 'date']),
});
export type SendList = typeof SendList.Type;

export const EditPrototypeModel = Schema.Struct({
  today: Schema.String,
  auths: Schema.Array(Authorization),
  tab: Tab,
  manageId: Schema.NullOr(Schema.String),
  detailId: Schema.NullOr(Schema.String),
  draft: Schema.NullOr(Draft),
  confirm: Schema.NullOr(Confirm),
  passId: Schema.NullOr(Schema.String),
  sendList: Schema.NullOr(SendList),
  toast: Schema.NullOr(Schema.String),
  toastId: Schema.Finite,
  seq: Schema.Finite,
});
export type EditPrototypeModel = typeof EditPrototypeModel.Type;

export const DraftField = Schema.Literals([
  'startDate',
  'endDate',
  'eventName',
  'name',
  'document',
]);
export type DraftField = typeof DraftField.Type;

export const Msg = UiSchema.TaggedEnum({
  SelectedTab: { tab: Tab },
  OpenedManage: { id: Schema.String },
  ClosedManage: {},
  ClosedDetail: {},
  StartedEdit: { id: Schema.String, part: Schema.String },
  CancelledEdit: {},
  ChangedField: { field: DraftField, value: Schema.String },
  ToggledWeekday: { day: Schema.Finite },
  ChangedGuest: {
    index: Schema.Finite,
    field: Schema.Literals(['name', 'document']),
    value: Schema.String,
  },
  AddedGuestRow: {},
  RemovedGuestRow: { index: Schema.Finite },
  AddedFavorite: { name: Schema.String, document: Schema.String },
  ToggledRemoved: { passId: Schema.String },
  SavedEdit: {},
  AskedCancel: { id: Schema.String },
  AskedRemove: { authId: Schema.String, passId: Schema.String },
  Confirmed: {},
  DismissedConfirm: {},
  OpenedPass: { passId: Schema.String },
  ClosedPass: {},
  SentPass: { passId: Schema.String },
  SentAll: {},
  ClosedSendList: {},
  SimulatedEntry: {},
  SimulatedMidnight: {},
  Reset: {},
  ClearedToast: { toastId: Schema.Finite },
  CycledVariant: { delta: Schema.Finite },
});
export type Msg = typeof Msg.Type;
