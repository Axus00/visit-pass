/**
 * PROTOTYPE (throwaway). Variant D — the owner's pick: A with two pieces of C.
 * «⋯» opens C's action list (each action with its current value, forbidden
 * ones greyed with their reason). Cambiar fecha, Corregir nombre o documento
 * and Agregar invitados open A's «Editar Autorización» form with its locked
 * fields; Quitar invitados opens C's checklist, so A's form has no inline ✕.
 */
import type { Html } from 'effect/ui/html';

import type { EditPrototypeModel, Msg } from './EditPrototypeMessage.ts';
import { EditSheet } from './VariantA.ts';
import { ActionsSheet, StepSheet } from './VariantC.ts';

type H = Html.H<Msg>;

export const VariantD = (h: H, model: EditPrototypeModel) => {
  const auth = model.auths.find((a) => a.id === model.manageId);
  const draft = model.draft;
  return [
    auth !== undefined &&
      draft === null &&
      ActionsSheet(h, model, auth, (part) =>
        part === 'add' ? 'all-add' : 'all'
      ),
    draft !== null &&
      (draft.part === 'remove'
        ? StepSheet(h, model, draft)
        : EditSheet(h, model, draft, false)),
  ];
};
