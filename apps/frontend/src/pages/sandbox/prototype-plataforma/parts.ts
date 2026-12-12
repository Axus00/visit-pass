/*
 * PROTOTYPE, throwaway (#47): view parts every variant shares: badges, the
 * legal fields, the Administrador rows, the Aviso versions and the dialogs.
 * Layouts stay in each variant.
 */
import { Predicate } from 'effect';
import type { Html } from 'effect/ui/html';

import {
  Badge,
  Button,
  Icon,
  Input,
  Label,
  cn,
  icons,
  menuClasses,
  tw,
} from '@repo/ui';

import { DropdownMenu } from '#common/components/DropdownMenu';
import { FormDialog } from '#common/components/FormDialog';
import { InputField } from '#common/components/InputField';
import { OptionSelect } from '#common/components/OptionSelect';
import { InitialsAvatar } from '#common/components/PageParts';
import { UserAvatar } from '#shell/components/UserMenu';

import {
  APPROVAL_BODY_OPTIONS,
  type Administrator,
  CONTRACT_OPTIONS,
  CreateUnitForm,
  FAKE_SUPERADMIN,
  GROUPING_OPTIONS,
  InviteAdminForm,
  LEGAL_GROUPS,
  LEGAL_LABELS,
  type LegalFieldName,
  LegalForm,
  type LegalGroupKey,
  StageMessage,
  type StageModel,
  type Unit,
  adminStatusVariant,
  changedLegalLabels,
  formatAdminStatus,
  formatDate,
  formatIsoDate,
  isInvitationExpired,
  missingLegalFields,
  selectedUnit,
} from './model.ts';

type H = Html.H<StageMessage>;

export const BLOCKED_NOTICE =
  'Unidad en preparación: las autorizaciones y el registro de visitas se activan cuando Visit Pass complete el alta.';

// ---------------------------------------------------------------------------
// Badges

export const UnitStatusBadge = (
  h: H,
  unit: Unit,
  options: { readonly withMissing?: boolean } = {}
) => {
  if (unit.status === 'operating')
    return Badge(h, { variant: 'success' }).children(
      Icon(h, icons.CircleCheck),
      'Operando'
    );
  const missing = missingLegalFields(unit.legal).length;
  const suffix =
    options.withMissing === true
      ? missing === 0
        ? ' · lista para habilitar'
        : ` · faltan ${missing}`
      : '';
  return Badge(h, { variant: 'warning' }).children(`En preparación${suffix}`);
};

/** `/privacidad/<slug>` with the lock that says it never changes. */
export const ImmutableSlug = (h: H, slug: string, className?: string) =>
  h.span
    .attr('title', 'El slug no cambia después de crear la unidad.')
    .class(
      cn(
        'inline-flex min-w-0 items-center gap-1 font-mono text-xs text-muted-foreground',
        className
      )
    )
    .children(
      Icon(h, icons.Lock, { class: tw`size-3 shrink-0` }),
      h.span.class('truncate').children(`/privacidad/${slug}`)
    );

/** A ring that fills with the share of legal data already loaded. */
export const ProgressRing = (h: H, done: number, total: number) => {
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - done / total);
  return h.span
    .class('relative grid size-10 shrink-0 place-items-center')
    .attr('aria-label', `${done} de ${total} datos legales`)
    .children(
      h.svg
        .attrs({ viewBox: '0 0 36 36', class: 'absolute inset-0 -rotate-90' })
        .children(
          h.circle.attrs({
            cx: '18',
            cy: '18',
            r: String(radius),
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '3',
            class: 'text-muted',
          }),
          h.circle.attrs({
            cx: '18',
            cy: '18',
            r: String(radius),
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '3',
            'stroke-linecap': 'round',
            'stroke-dasharray': String(circumference),
            'stroke-dashoffset': String(offset),
            class: done === total ? 'text-success' : 'text-warning',
          })
        ),
      h.span
        .class('text-[0.6rem] font-semibold tabular-nums')
        .children(`${done}/${total}`)
    );
};

// ---------------------------------------------------------------------------
// Legal data

const LEGAL_ATTRS: Partial<Record<LegalFieldName, Record<string, string>>> = {
  legalName: { placeholder: 'Conjunto Residencial … P.H.' },
  nit: { placeholder: '900.482.913-1', inputmode: 'numeric' },
  address: { placeholder: 'Carrera 45 # 12-30' },
  city: { placeholder: 'Medellín' },
  contactPerson: { placeholder: 'Administración' },
  contactHours: { placeholder: 'Lunes a viernes, 8:00 a 17:00' },
  phone: { placeholder: '604 444 1234', type: 'tel', inputmode: 'tel' },
  email: {
    placeholder: 'administracion@conjunto.co',
    type: 'email',
    inputmode: 'email',
    autocapitalize: 'none',
  },
  approvalDate: { type: 'date' },
  contractSignedAt: { type: 'date' },
};

const errorOf = (field: {
  readonly _tag: string;
  readonly errors?: unknown;
}) =>
  field._tag === 'Invalid' && Array.isArray(field.errors)
    ? String(field.errors[0])
    : null;

/** One legal field: text, date, the months stepper or a select. */
export const LegalField = (h: H, model: StageModel, name: LegalFieldName) => {
  const { fields } = LegalForm.validate(model.legalForm);
  const field = fields[name];
  const onInput = (change: { name: LegalFieldName; value: string }) =>
    StageMessage.ChangedLegalField(change);

  if (name === 'approvalBody' || name === 'contractVersion') {
    const options =
      name === 'approvalBody' ? APPROVAL_BODY_OPTIONS : CONTRACT_OPTIONS;
    return OptionSelect(h, {
      key: `legal-${name}`,
      props: {
        label: LEGAL_LABELS[name],
        value: field.value === '' ? null : field.value,
        options,
        placeholder: 'Elige una opción',
        error: errorOf(field),
      },
      onEmit: ({ value }) => StageMessage.ChangedLegalField({ name, value }),
    });
  }

  if (name === 'retentionMonths') {
    const id = h.id(name);
    const invalid = field._tag === 'Invalid';
    return h.div.class('flex flex-col gap-1.5').children(
      Label(h).attr('for', id).children(LEGAL_LABELS[name]),
      h.div.class('flex items-center gap-2').children(
        Input(h, { class: tw`w-24` })
          .attrs({
            id,
            type: 'number',
            min: '3',
            max: '24',
            step: '1',
            inputmode: 'numeric',
            'aria-invalid': `${invalid}`,
          })
          .value(field.value)
          .on('input', ({ value }) => onInput({ name, value })),
        h.span.class('text-sm text-muted-foreground').children('meses')
      ),
      invalid
        ? h.p.class('text-xs text-destructive').children(errorOf(field))
        : h.p
            .class('text-xs text-muted-foreground')
            .children('De 3 a 24 meses. 12 por defecto.')
    );
  }

  return InputField(h, {
    name,
    label: LEGAL_LABELS[name],
    field,
    onInput,
    attrs: LEGAL_ATTRS[name] ?? {},
  });
};

export const legalGroup = (key: LegalGroupKey) =>
  LEGAL_GROUPS.find((group) => group.key === key)!;

/** The fields of one legal group, two per row on wide screens. */
export const LegalGroupFields = (h: H, model: StageModel, key: LegalGroupKey) =>
  h.div.class('grid gap-4 sm:grid-cols-2').children(
    legalGroup(key).fields.map((name) =>
      h.div
        .key(name)
        .class(
          cn(
            'min-w-0',
            (name === 'legalName' || name === 'address') && 'sm:col-span-2'
          )
        )
        .children(LegalField(h, model, name))
    )
  );

export const ContractHistory = (h: H, unit: Unit) =>
  unit.contractHistory.length > 0 &&
  h.div
    .class('rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground')
    .children(
      h.p.class('font-medium text-foreground').children('Contratos anteriores'),
      unit.contractHistory.map((record) =>
        h.p
          .key(`${record.version}-${record.signedAt}`)
          .children(
            `${CONTRACT_OPTIONS.find(({ value }) => value === record.version)?.label ?? record.version}, firmado el ${formatIsoDate(record.signedAt)}; reemplazado el ${formatDate(record.replacedAt)}.`
          )
      )
    );

/** What the save does: nothing versioned in preparación, N+1 once operating. */
export const SaveHint = (h: H, unit: Unit) =>
  unit.status === 'operating'
    ? h.p
        .class(
          'flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs'
        )
        .children(
          Icon(h, icons.Info, { class: tw`mt-0.5 size-3.5 shrink-0` }),
          `Esta unidad está operando: guardar cambios publica la versión ${(unit.notices[0]?.version ?? 0) + 1} del Aviso de privacidad y de la Política de tratamiento.`
        )
    : h.p
        .class('text-xs text-muted-foreground')
        .children(
          'En preparación los cambios no crean versiones. Puedes guardar con datos incompletos.'
        );

export const LegalActions = (h: H, model: StageModel, unit: Unit) => {
  const dirty = LEGAL_GROUPS.some(({ fields }) =>
    fields.some((name) => model.legalForm.values[name] !== unit.legal[name])
  );
  return h.div
    .class('flex flex-wrap items-center justify-end gap-2')
    .children(
      dirty &&
        Button(h, { variant: 'ghost' })
          .on('click', StageMessage.ClickedDiscardLegal())
          .children('Descartar cambios'),
      Button(h, { type: 'submit', disabled: !dirty }).children(
        unit.status === 'operating' ? 'Guardar y publicar…' : 'Guardar'
      )
    );
};

/** Clickable chips naming each missing field. */
export const MissingChips = (h: H, unit: Unit) =>
  h.ul
    .class('flex flex-wrap gap-1.5')
    .children(
      missingLegalFields(unit.legal).map((name) =>
        h.li
          .key(name)
          .children(
            h.button
              .attr('type', 'button')
              .class(
                'rounded-full border border-warning/50 bg-background px-2.5 py-0.5 text-xs font-medium hover:bg-warning/15'
              )
              .on('click', StageMessage.ClickedMissingField({ name }))
              .children(LEGAL_LABELS[name])
          )
      )
    );

// ---------------------------------------------------------------------------
// Administradores

export const AdminRow = (h: H, admin: Administrator) => {
  const isPending = admin.status === 'pending';
  const expired = isInvitationExpired(admin);
  const action = (
    variant: 'outline' | 'ghost',
    icon: Icon,
    label: string,
    message: StageMessage
  ) =>
    Button(h, { variant, size: 'sm' })
      .on('click', message)
      .children(Icon(h, icon), label);
  return h.li
    .key(admin.id)
    .class(
      cn(
        'flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4',
        admin.status === 'revoked' && 'opacity-60'
      )
    )
    .children(
      h.div.class('flex min-w-0 flex-1 items-center gap-3').children(
        InitialsAvatar(h, {
          initials: admin.name
            .split(' ')
            .map((part) => part[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        }),
        h.div
          .class('flex min-w-0 flex-col gap-0.5')
          .children(
            h.p.class('truncate font-medium').children(admin.name),
            h.p
              .class('truncate text-sm text-muted-foreground')
              .children(admin.email),
            isPending &&
              h.p
                .class(
                  cn(
                    'flex items-center gap-1.5 text-xs',
                    expired ? 'text-destructive' : 'text-muted-foreground'
                  )
                )
                .children(
                  Icon(h, icons.MailQuestion, { class: tw`size-3.5` }),
                  expired
                    ? `Invitación enviada el ${formatDate(admin.invitedAt)}; venció a los 30 días.`
                    : `Invitación enviada el ${formatDate(admin.invitedAt)}.`
                ),
            admin.status === 'revoked' &&
              h.p
                .class('text-xs text-muted-foreground')
                .children(`Revocado el ${formatDate(admin.changedAt)}.`)
          )
      ),
      h.div
        .class(
          'flex flex-wrap items-center gap-2 pl-13 md:max-w-1/2 md:justify-end md:pl-0'
        )
        .children(
          Badge(h, { variant: adminStatusVariant(admin) }).children(
            formatAdminStatus(admin)
          ),
          isPending &&
            action(
              expired ? 'outline' : 'ghost',
              icons.Send,
              'Reenviar',
              StageMessage.ClickedResendAdmin({ id: admin.id })
            ),
          isPending &&
            action(
              'ghost',
              icons.UserX,
              'Retirar',
              StageMessage.ClickedRemoveAdmin({ id: admin.id })
            ),
          admin.status === 'active' &&
            action(
              'ghost',
              icons.UserX,
              'Revocar',
              StageMessage.ClickedRemoveAdmin({ id: admin.id })
            )
        )
    );
};

export const AdminList = (h: H, unit: Unit) =>
  h.ul
    .class('divide-y rounded-xl border bg-card')
    .children(unit.administrators.map((admin) => AdminRow(h, admin)));

export const InviteAdminButton = (h: H, label = 'Invitar Administrador') =>
  Button(h, { variant: 'outline' })
    .on('click', StageMessage.ClickedInviteAdmin())
    .children(Icon(h, icons.UserPlus), label);

// ---------------------------------------------------------------------------
// Versiones del Aviso

export const NoticeList = (h: H, unit: Unit) =>
  unit.notices.length === 0
    ? h.div
        .class(
          'flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center'
        )
        .children(
          Icon(h, icons.FileText, { class: tw`size-5 text-muted-foreground` }),
          h.p.class('font-medium').children('Sin versiones publicadas'),
          h.p
            .class('max-w-sm text-sm text-muted-foreground')
            .children(
              '"Habilitar operación" publica la v1 del Aviso de privacidad y de la Política de tratamiento.'
            )
        )
    : h.ol.class('divide-y rounded-xl border bg-card').children(
        unit.notices.map((notice, i) =>
          h.li
            .key(String(notice.version))
            .class('flex flex-col gap-2 p-4 sm:flex-row sm:items-center')
            .children(
              h.div
                .class('flex min-w-0 flex-1 items-center gap-3')
                .children(
                  h.span
                    .class(
                      'grid size-10 shrink-0 place-items-center rounded-lg bg-secondary font-semibold text-primary'
                    )
                    .children(`v${notice.version}`),
                  h.div
                    .class('flex min-w-0 flex-col gap-0.5')
                    .children(
                      h.p
                        .class('flex items-center gap-2 font-medium')
                        .children(
                          `Publicada el ${formatDate(notice.publishedAt)}`,
                          i === 0 &&
                            Badge(h, { variant: 'success' }).children('Vigente')
                        ),
                      h.p
                        .class('text-xs text-muted-foreground')
                        .children(notice.changes.join(' · '))
                    )
                ),
              h.div
                .class('flex gap-2 pl-13 sm:pl-0')
                .children(
                  Button(h, { variant: 'ghost', size: 'sm' }).children(
                    Icon(h, icons.FileText),
                    'Aviso'
                  ),
                  Button(h, { variant: 'ghost', size: 'sm' }).children(
                    Icon(h, icons.FileText),
                    'Política'
                  )
                )
            )
        )
      );

// ---------------------------------------------------------------------------
// Creation

export const CreateUnitFields = (h: H, model: StageModel) => {
  const { fields } = CreateUnitForm.validate(model.createForm);
  const onInput = (change: {
    name: 'name' | 'slug' | 'adminName' | 'adminEmail';
    value: string;
  }) => StageMessage.ChangedCreateField(change);
  const slug = model.createForm.values.slug;
  return h.div.class('flex flex-col gap-4').children(
    InputField(h, {
      name: 'name',
      label: 'Nombre visible',
      field: fields.name,
      onInput,
      attrs: { autofocus: '', placeholder: 'Conjunto Los Álamos' },
    }),
    h.div.class('flex flex-col gap-1.5').children(
      InputField(h, {
        name: 'slug',
        label: 'Slug',
        field: fields.slug,
        onInput,
        attrs: { placeholder: 'conjunto-los-alamos', spellcheck: 'false' },
      }),
      model.slugTaken &&
        h.p
          .class('text-xs text-destructive')
          .children('Otra Unidad residencial ya usa este slug.'),
      h.p
        .class('flex items-center gap-1 text-xs text-muted-foreground')
        .children(
          Icon(h, icons.Lock, { class: tw`size-3` }),
          'No se puede cambiar después. Será ',
          h.span
            .class('font-mono text-foreground')
            .children(`/privacidad/${slug === '' ? '…' : slug}`)
        )
    ),
    OptionSelect(h, {
      key: 'grouping',
      props: {
        label: 'Palabra de Agrupación',
        value:
          model.createForm.values.groupingWord === ''
            ? null
            : model.createForm.values.groupingWord,
        options: GROUPING_OPTIONS,
        placeholder: 'Torre, Bloque, Interior, Manzana o ninguna',
        error: errorOf(fields.groupingWord),
      },
      onEmit: ({ value }) => StageMessage.PickedGroupingWord({ value }),
    }),
    h.p
      .class('-mt-2 text-xs text-muted-foreground')
      .children('El Administrador puede cambiarla después.'),
    h.div.class('grid gap-4 sm:grid-cols-2').children(
      InputField(h, {
        name: 'adminName',
        label: 'Nombre del primer Administrador',
        field: fields.adminName,
        onInput,
        attrs: { placeholder: 'Nombre y apellido' },
      }),
      InputField(h, {
        name: 'adminEmail',
        label: 'Correo del primer Administrador',
        field: fields.adminEmail,
        onInput,
        attrs: {
          placeholder: 'nombre@correo.com',
          type: 'email',
          inputmode: 'email',
          autocapitalize: 'none',
        },
      })
    ),
    h.p
      .class('rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground')
      .children(
        'Se crea la Unidad residencial en preparación, con la Membresía pendiente del Administrador y su Invitación por correo, que vence a los 30 días.'
      )
  );
};

// ---------------------------------------------------------------------------
// Dialogs

const renderNotice = (unit: Unit) => {
  const { legal } = unit;
  return [
    `${legal.legalName} (NIT ${legal.nit}), con domicilio en ${legal.address}, ${legal.city}, es Responsable del tratamiento de los datos de quienes ingresan a ${unit.name}.`,
    `Los usamos para controlar el acceso y la seguridad de la copropiedad, y los conservamos ${legal.retentionMonths} meses desde cada Ingreso.`,
    `Para consultar, corregir o suprimir sus datos, acuda a ${legal.contactPerson} (${legal.contactHours}), ${legal.phone}, ${legal.email}.`,
    `Política de tratamiento completa: visitpass.co/privacidad/${unit.slug}.`,
  ];
};

/** Every dialog the platform opens; each stays drawn so closing animates. */
export const Dialogs = (
  h: H,
  model: StageModel,
  options: { readonly mobile: boolean; readonly createInDialog: boolean }
) => {
  const { mobile } = options;
  const unit = selectedUnit(model);
  const invite = InviteAdminForm.validate(model.inviteForm).fields;
  const onInvite = (change: { name: 'name' | 'email'; value: string }) =>
    StageMessage.ChangedInviteField(change);
  const target = unit?.administrators.find(
    ({ id }) => id === model.removeTarget
  );
  const isRevoke = target?.status === 'active';
  const lastActive =
    isRevoke &&
    unit?.administrators.filter(({ status }) => status === 'active').length ===
      1;
  const nextVersion = (unit?.notices[0]?.version ?? 0) + 1;

  return h.div.class('contents').children(
    options.createInDialog &&
      FormDialog(h, {
        key: 'create',
        open: model.dialog === 'create',
        mobile,
        title: 'Nueva Unidad residencial',
        description:
          'Crea la unidad y envía la Invitación a su primer Administrador.',
        onClose: StageMessage.ClosedCreate(),
        onSubmit: StageMessage.SubmittedCreate(),
        body: [CreateUnitFields(h, model)],
        pending: false,
        submitLabel: 'Crear e invitar',
      }),
    FormDialog(h, {
      key: 'invite',
      open: model.dialog === 'invite',
      mobile,
      title: 'Invitar Administrador',
      description: `Crea una Membresía pendiente de Administrador en ${unit?.name ?? 'la unidad'} y envía la Invitación.`,
      onClose: StageMessage.ClosedDialog(),
      onSubmit: StageMessage.SubmittedInvite(),
      body: [
        h.div.class('flex flex-col gap-4 pb-1').children(
          InputField(h, {
            name: 'email',
            label: 'Correo',
            field: invite.email,
            onInput: onInvite,
            attrs: {
              autofocus: '',
              type: 'email',
              placeholder: 'nombre@correo.com',
            },
          }),
          InputField(h, {
            name: 'name',
            label: 'Nombre',
            field: invite.name,
            onInput: onInvite,
            attrs: { placeholder: 'Nombre y apellido' },
          })
        ),
      ],
      pending: false,
      submitLabel: 'Invitar',
    }),
    FormDialog(h, {
      key: 'enable',
      open: model.dialog === 'enable',
      mobile,
      title: 'Habilitar operación',
      description:
        'Revisa el Aviso de privacidad con los datos de la unidad. Al habilitar se publica la v1 del Aviso y de la Política de tratamiento, y se activan las Autorizaciones, los Turnos y los Ingresos. No se puede deshacer.',
      onClose: StageMessage.ClosedDialog(),
      onSubmit: StageMessage.ConfirmedEnable(),
      body: [
        Predicate.isNotUndefined(unit) &&
          h.div
            .class(
              'flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg border bg-muted/40 p-4 text-sm'
            )
            .children(
              h.p
                .class(
                  'text-xs font-semibold tracking-wide text-muted-foreground uppercase'
                )
                .children('Aviso de privacidad · v1'),
              renderNotice(unit).map((line) => h.p.key(line).children(line))
            ),
      ],
      pending: false,
      submitLabel: 'Publicar v1 y habilitar',
    }),
    FormDialog(h, {
      key: 'confirm-save',
      open: model.dialog === 'confirmSave',
      mobile,
      title: `Publicar la versión ${nextVersion}`,
      description: `Esta unidad está operando. Guardar publica la v${nextVersion} del Aviso de privacidad y de la Política de tratamiento; las Visitas nuevas guardarán esa versión.`,
      onClose: StageMessage.ClosedDialog(),
      onSubmit: StageMessage.ConfirmedSaveLegal(),
      body: [
        Predicate.isNotUndefined(unit) &&
          h.div
            .class('flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-sm')
            .children(
              h.p.class('font-medium').children('Cambios'),
              h.ul
                .class('list-disc pl-5 text-muted-foreground')
                .children(
                  changedLegalLabels(model, unit).map((label) =>
                    h.li.key(label).children(label)
                  )
                )
            ),
      ],
      pending: false,
      submitLabel: `Guardar y publicar v${nextVersion}`,
    }),
    FormDialog(h, {
      key: 'remove',
      open: model.dialog === 'remove',
      mobile,
      title: isRevoke ? 'Revocar Administrador' : 'Retirar Invitación',
      description: isRevoke
        ? `${target?.name ?? ''} deja de administrar ${unit?.name ?? ''}. Su Membresía se conserva como revocada para el historial.`
        : `La Invitación de ${target?.email ?? ''} deja de servir.`,
      onClose: StageMessage.ClosedDialog(),
      onSubmit: StageMessage.ConfirmedRemoveAdmin(),
      body: [
        lastActive === true &&
          h.p
            .class(
              'flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
            )
            .children(
              Icon(h, icons.TriangleAlert, { class: tw`mt-0.5 size-4` }),
              'Es el único Administrador activo: la unidad se queda sin nadie que la administre hasta que invites a otro.'
            ),
      ],
      pending: false,
      submitLabel: isRevoke ? 'Revocar' : 'Retirar',
      destructive: true,
    })
  );
};

// ---------------------------------------------------------------------------
// User menu

const itemAttrs = {
  'data-slot': 'dropdown-menu-item',
  'data-variant': 'default',
} as const;

/** The avatar menu of a Superadmin who also has Membresías. */
export const PlatformUserMenu = (
  h: H,
  options: { readonly current: 'platform' | 'app' } = { current: 'platform' }
) => {
  const items = [
    { value: 'platform', label: 'Plataforma', icon: icons.Building2 },
    { value: 'app', label: 'Mis Unidades residenciales', icon: icons.Home },
    { value: 'profile', label: 'Mi perfil', icon: icons.UserRound },
    { value: 'signout', label: 'Cerrar sesión', icon: icons.LogOut },
  ];
  return DropdownMenu(h, {
    key: 'platform-user-menu',
    props: {
      items: items.map(({ value, label }) => ({ value, label })),
      align: 'end',
      sideOffset: 4,
      popupClass: tw`w-64`,
    },
    onEmit: { Picked: ({ value }) => StageMessage.PickedMenuItem({ value }) },
    view: (menu) => {
      const trigger = menu
        .trigger({
          element: h.button
            .attrs({
              'data-slot': 'dropdown-menu-trigger',
              'aria-label': 'Abrir menú de usuario',
            })
            .class(
              'rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring'
            ),
        })
        .children(UserAvatar(h, FAKE_SUPERADMIN));
      const popup =
        menu.shown &&
        menu.positioner(h.div).children(
          menu.popup(h.div).children(
            h.div
              .class('px-2 py-2')
              .children(
                h.p
                  .class('truncate text-sm font-medium')
                  .children('Sofía Gómez'),
                h.p
                  .class('truncate text-sm text-muted-foreground')
                  .children(FAKE_SUPERADMIN.email)
              ),
            menu.separator(h.div),
            items.map(({ value, label, icon }) =>
              menu
                .item({
                  element: h.div.attrs(itemAttrs).class(menuClasses.item),
                  value,
                })
                .children(
                  Icon(h, icon),
                  h.span.class('flex-1').children(label),
                  value === options.current &&
                    Icon(h, icons.Check, { class: tw`text-muted-foreground` })
                )
            )
          )
        );
      return h.div.style({ display: 'contents' }).children(trigger, popup);
    },
  });
};
