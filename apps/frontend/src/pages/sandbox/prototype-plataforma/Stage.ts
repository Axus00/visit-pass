/*
 * PROTOTYPE, throwaway (#47): the in-memory platform. One Model and one
 * `update` for every variant; the variant only changes the view.
 */
import { Effect, Option, Predicate, Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import { showToast } from '#common/commands/Toasts';

import { EntryScreen } from './EntryScreen.ts';
import { MemberScreen } from './MemberScreen.ts';
import { VariantA } from './VariantA.ts';
import { VariantB } from './VariantB.ts';
import { VariantC } from './VariantC.ts';
import {
  CreateUnitForm,
  DetailSection,
  EMPTY_CREATE_FORM,
  EMPTY_INVITE_FORM,
  EMPTY_LEGAL,
  InviteAdminForm,
  LEGAL_GROUPS,
  LegalForm,
  ListFilter,
  NOW,
  PrototypeVariant,
  SCENARIO_SEEDS,
  Scenario,
  Screen,
  StageMessage,
  type StageModel,
  StageModel as StageModelSchema,
  type Unit,
  changedLegalLabels,
  isInvitationExpired,
  isLegalDirty,
  legalFormOf,
  missingLegalFields,
  selectedUnit,
  slugify,
  validLegalValues,
} from './model.ts';
import { Dialogs } from './parts.ts';

/** Posts a success toast; the prototype's only side effect. */
export class ShowPrototypeToast extends Command.Service<ShowPrototypeToast>()(
  'prototype/ShowToast',
  { args: { title: Schema.String, description: Schema.String } }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Toaster,
      (toaster) =>
        ({ title, description }) =>
          showToast(toaster, {
            type: 'success',
            title,
            description: description === '' ? undefined : description,
          }).pipe(Effect.asVoid)
    )
  );
}

const toast = (title: string, description = '') =>
  ShowPrototypeToast.make({ title, description });

/** The first step of C that still needs work. */
const firstOpenStep = (unit: Unit | undefined) => {
  if (Predicate.isUndefined(unit)) return '';
  const hasActiveAdmin = unit.administrators.some(
    ({ status }) => status === 'active'
  );
  if (unit.administrators.some(isInvitationExpired) || !hasActiveAdmin)
    return 'admins';
  const missing = missingLegalFields(unit.legal);
  const group = LEGAL_GROUPS.find(({ fields }) =>
    fields.some((name) => missing.includes(name))
  );
  return group?.key ?? 'enable';
};

const withUnit = (model: StageModel, slug: string | null): StageModel => {
  const unit = model.units.find((candidate) => candidate.slug === slug);
  return {
    ...model,
    selected: unit?.slug ?? null,
    creating: false,
    dialog: 'none',
    section: 'legal',
    legalForm: Predicate.isUndefined(unit)
      ? LegalForm.init({ ...EMPTY_LEGAL, mode: 'preparing' })
      : legalFormOf(unit),
    openStep: firstOpenStep(unit),
  };
};

const updateUnit = (
  model: StageModel,
  slug: string,
  change: (unit: Unit) => Unit
): StageModel => ({
  ...model,
  units: model.units.map((unit) => (unit.slug === slug ? change(unit) : unit)),
});

const closedCreate = {
  creating: false,
  dialog: 'none' as const,
  createForm: EMPTY_CREATE_FORM,
  slugEdited: false,
  slugTaken: false,
};

export const Stage = Html.component({
  name: 'PlataformaPrototypeStage',
  props: Schema.Struct({
    variant: PrototypeVariant,
    scenario: Scenario,
    screen: Screen,
    unit: Schema.optional(Schema.String),
    mobile: Schema.Boolean,
  }),
  model: StageModelSchema,
  message: StageMessage,
})
  .make({
    init: ($) => {
      const seed = SCENARIO_SEEDS[$.props.scenario];
      const requested = $.props.unit;
      const slug = requested === 'lista' ? null : (requested ?? seed.focus);
      const base: StageModel = {
        units: seed.units,
        selected: null,
        ...closedCreate,
        legalForm: LegalForm.init({ ...EMPTY_LEGAL, mode: 'preparing' }),
        section: 'legal',
        inviteForm: EMPTY_INVITE_FORM,
        removeTarget: null,
        filter: 'all',
        query: '',
        openStep: '',
      };
      return withUnit(base, slug);
    },
    update: {
      ClickedUnit: ($, { slug }) => $.set(withUnit($.model, slug)),
      ClickedBackToList: ($) => $.set(withUnit($.model, null)),
      ClickedNewUnit: ($) =>
        $.props.variant === 'A'
          ? $.evolve({ dialog: 'create' })
          : $.set({ ...withUnit($.model, null), creating: true }),
      ClosedCreate: ($) => $.evolve(closedCreate),
      ChangedCreateField: ($, { name, value }) => {
        const form = CreateUnitForm.change(name, value)($.model.createForm);
        const followsName = name === 'name' && !$.model.slugEdited;
        return $.evolve({
          createForm: followsName
            ? CreateUnitForm.change('slug', slugify(value))(form)
            : form,
          slugEdited: $.model.slugEdited || name === 'slug',
          slugTaken: name === 'slug' || followsName ? false : $.model.slugTaken,
        });
      },
      PickedGroupingWord: ($, { value }) =>
        $.evolve({ createForm: CreateUnitForm.change('groupingWord', value) }),
      SubmittedCreate: ($) => {
        const form = CreateUnitForm.submit($.model.createForm);
        const values = CreateUnitForm.validate(form).value;
        if (Option.isNone(values)) return $.evolve({ createForm: form });

        const { name, slug, groupingWord, adminName, adminEmail } =
          values.value;
        const isTaken = $.model.units.some((unit) => unit.slug === slug);
        if (isTaken) return $.evolve({ createForm: form, slugTaken: true });

        const unit: Unit = {
          slug,
          name: name.trim(),
          groupingWord:
            groupingWord === 'ninguna'
              ? null
              : (groupingWord as NonNullable<Unit['groupingWord']>),
          status: 'preparing',
          createdAt: NOW,
          operatingSince: null,
          legal: EMPTY_LEGAL,
          notices: [],
          contractHistory: [],
          administrators: [
            {
              id: `new-${slug}`,
              name: adminName.trim(),
              email: adminEmail.trim(),
              status: 'pending',
              invitedAt: NOW,
              changedAt: NOW,
            },
          ],
          apartments: 0,
          members: 0,
        };
        const next = withUnit(
          { ...$.model, ...closedCreate, units: [unit, ...$.model.units] },
          slug
        );
        return $.set(next).run(
          toast(
            `Creaste ${unit.name}.`,
            `Enviamos la Invitación a ${adminEmail.trim()}. La unidad queda en preparación.`
          )
        );
      },
      ChangedLegalField: ($, { name, value }) =>
        $.evolve({ legalForm: LegalForm.change(name, value) }),
      ClickedDiscardLegal: ($) => {
        const unit = selectedUnit($.model);
        return Predicate.isUndefined(unit)
          ? $.model
          : $.evolve({ legalForm: legalFormOf(unit) });
      },
      SubmittedLegal: ($) => {
        const unit = selectedUnit($.model);
        if (Predicate.isUndefined(unit)) return $.model;

        const form = LegalForm.submit($.model.legalForm);
        const values = validLegalValues(form);
        const isUnchanged = !isLegalDirty($.model, unit);
        if (Option.isNone(values) || isUnchanged)
          return $.evolve({ legalForm: form });

        if (unit.status === 'operating')
          return $.evolve({ legalForm: form, dialog: 'confirmSave' });

        const legal = values.value;
        const saved = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          legal,
        }));
        const missing = missingLegalFields(legal).length;
        return $.set({
          ...saved,
          legalForm: LegalForm.init({ ...legal, mode: unit.status }),
        }).run(
          toast(
            'Datos legales guardados.',
            missing === 0
              ? 'Ya puedes habilitar la operación.'
              : `Faltan ${missing} datos para habilitar la operación.`
          )
        );
      },
      ConfirmedSaveLegal: ($) => {
        const unit = selectedUnit($.model);
        const values = validLegalValues($.model.legalForm);
        if (Predicate.isUndefined(unit) || Option.isNone(values))
          return $.model;

        const legal = values.value;
        const version = (unit.notices[0]?.version ?? 0) + 1;
        const isNewContract =
          unit.legal.contractVersion !== '' &&
          (legal.contractVersion !== unit.legal.contractVersion ||
            legal.contractSignedAt !== unit.legal.contractSignedAt);
        const saved = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          legal,
          notices: [
            {
              version,
              publishedAt: NOW,
              changes: changedLegalLabels($.model, unit),
            },
            ...current.notices,
          ],
          contractHistory: isNewContract
            ? [
                {
                  version: unit.legal.contractVersion,
                  signedAt: unit.legal.contractSignedAt,
                  replacedAt: NOW,
                },
                ...current.contractHistory,
              ]
            : current.contractHistory,
        }));
        return $.set({
          ...saved,
          dialog: 'none',
          legalForm: LegalForm.init({ ...legal, mode: 'operating' }),
        }).run(
          toast(
            `Publicaste la v${version} del Aviso de privacidad.`,
            'Las Visitas nuevas guardan esta versión.'
          )
        );
      },
      SelectedSection: ($, { value }) =>
        Schema.is(DetailSection)(value)
          ? $.evolve({ section: value })
          : $.model,
      ClickedMissingField: ($, { name }) => {
        const group = LEGAL_GROUPS.find(({ fields }) =>
          (fields as ReadonlyArray<string>).includes(name)
        );
        return $.evolve({ section: 'legal', openStep: group?.key ?? '' });
      },
      ClickedEnable: ($) => {
        const unit = selectedUnit($.model);
        const isReady =
          Predicate.isNotUndefined(unit) &&
          unit.status === 'preparing' &&
          missingLegalFields(unit.legal).length === 0;
        return isReady ? $.evolve({ dialog: 'enable' }) : $.model;
      },
      ConfirmedEnable: ($) => {
        const unit = selectedUnit($.model);
        if (Predicate.isUndefined(unit)) return $.model;

        const enabled = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          status: 'operating',
          operatingSince: NOW,
          notices: [
            { version: 1, publishedAt: NOW, changes: ['Primera versión'] },
          ],
        }));
        return $.set({
          ...enabled,
          dialog: 'none',
          legalForm: LegalForm.init({ ...unit.legal, mode: 'operating' }),
          openStep: 'enable',
        }).run(
          toast(
            `${unit.name} ya está operando.`,
            'Publicaste la v1 del Aviso de privacidad y de la Política de tratamiento.'
          )
        );
      },
      ClosedDialog: ($) =>
        $.evolve({
          dialog: 'none',
          inviteForm: EMPTY_INVITE_FORM,
          removeTarget: null,
        }),
      ClickedInviteAdmin: ($) => $.evolve({ dialog: 'invite' }),
      ChangedInviteField: ($, { name, value }) =>
        $.evolve({ inviteForm: InviteAdminForm.change(name, value) }),
      SubmittedInvite: ($) => {
        const unit = selectedUnit($.model);
        const form = InviteAdminForm.submit($.model.inviteForm);
        const values = InviteAdminForm.validate(form).value;
        if (Predicate.isUndefined(unit) || Option.isNone(values))
          return $.evolve({ inviteForm: form });

        const { name, email } = values.value;
        const invited = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          administrators: [
            ...current.administrators,
            {
              id: `inv-${current.administrators.length}`,
              name: name.trim(),
              email: email.trim(),
              status: 'pending',
              invitedAt: NOW,
              changedAt: NOW,
            },
          ],
        }));
        return $.set({
          ...invited,
          dialog: 'none',
          inviteForm: EMPTY_INVITE_FORM,
        }).run(toast(`Invitaste a ${name.trim()} como Administrador.`));
      },
      ClickedResendAdmin: ($, { id }) => {
        const unit = selectedUnit($.model);
        const admin = unit?.administrators.find((item) => item.id === id);
        if (Predicate.isUndefined(unit) || Predicate.isUndefined(admin))
          return $.model;

        const resent = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          administrators: current.administrators.map((item) =>
            item.id === id ? { ...item, invitedAt: NOW, changedAt: NOW } : item
          ),
        }));
        return $.set(resent).run(
          toast(
            `Reenviaste la Invitación a ${admin.email}.`,
            'Vence en 30 días.'
          )
        );
      },
      ClickedRemoveAdmin: ($, { id }) =>
        $.evolve({ dialog: 'remove', removeTarget: id }),
      ConfirmedRemoveAdmin: ($) => {
        const unit = selectedUnit($.model);
        const admin = unit?.administrators.find(
          ({ id }) => id === $.model.removeTarget
        );
        if (Predicate.isUndefined(unit) || Predicate.isUndefined(admin))
          return $.model;

        const isRevoke = admin.status === 'active';
        const removed = updateUnit($.model, unit.slug, (current) => ({
          ...current,
          administrators: isRevoke
            ? current.administrators.map((item) =>
                item.id === admin.id
                  ? { ...item, status: 'revoked' as const, changedAt: NOW }
                  : item
              )
            : current.administrators.filter((item) => item.id !== admin.id),
        }));
        return $.set({ ...removed, dialog: 'none', removeTarget: null }).run(
          toast(
            isRevoke
              ? `Revocaste a ${admin.name}.`
              : `Retiraste la Invitación de ${admin.email}.`
          )
        );
      },
      ChangedFilter: ($, { value }) =>
        Schema.is(ListFilter)(value) ? $.evolve({ filter: value }) : $.model,
      ChangedQuery: ($, { value }) => $.evolve({ query: value }),
      ToggledStep: ($, { step }) =>
        $.evolve({ openStep: (open) => (open === step ? '' : step) }),
      PickedMenuItem: ($, { value }) => {
        if (value === 'platform') return $.set(withUnit($.model, null));
        const targets: Record<string, string> = {
          app: '/app: Mis Unidades residenciales',
          profile: '/app/perfil',
          signout: '/signout',
        };
        return $.run(toast(`Iría a ${targets[value] ?? value}`, 'Prototipo.'));
      },
    },
    view: (h, model) => {
      const { variant, screen, mobile } = h.props;
      if (screen === 'entrada') return EntryScreen(h);
      if (screen === 'miembro') return MemberScreen(h, { variant });

      const page =
        variant === 'A'
          ? VariantA(h, model, { mobile })
          : variant === 'B'
            ? VariantB(h, model, { mobile })
            : VariantC(h, model, { mobile });
      return h.div
        .class('contents')
        .children(
          page,
          Dialogs(h, model, { mobile, createInDialog: variant === 'A' })
        );
    },
  })
  .pipe(Component.provide(ShowPrototypeToast.layer));
