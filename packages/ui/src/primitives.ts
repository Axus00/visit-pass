/** Stateless kit wrappers return builders so callers can add events and children. */
import type { Html } from 'effect/ui/html';

import { Icon, icons } from './Icon.ts';
import * as styles from './classes.ts';

const { cn, cardClasses, fieldClasses, globalSpinnerClasses: spinner } = styles;

interface Styled {
  readonly class?: string | undefined;
}

export interface ButtonOptions extends Styled, styles.ButtonVariants {
  readonly pending?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly type?: 'button' | 'submit' | 'reset' | undefined;
}

export const Button = <M>(h: Html.H<M>, options: ButtonOptions = {}) =>
  h.button
    .attrs({ 'data-slot': 'button', type: options.type ?? 'button' })
    .class(cn(styles.buttonVariants(options)))
    .disabled(options.disabled === true || options.pending === true);

export const ButtonLink = <M>(
  h: Html.H<M>,
  options: Styled & styles.ButtonVariants & { readonly href: string }
) =>
  h.a
    .attrs({ 'data-slot': 'button', href: options.href })
    .class(cn(styles.buttonVariants(options)));

export const Badge = <M>(
  h: Html.H<M>,
  options: Styled & styles.BadgeVariants = {}
) =>
  h.span
    .attrs({
      'data-slot': 'badge',
      'data-variant': options.variant ?? 'default',
    })
    .class(cn(styles.badgeVariants(options)));

const slotted =
  (slot: string, classes: string) =>
  <M>(h: Html.H<M>, options: Styled = {}) =>
    h.div.attr('data-slot', slot).class(cn(classes, options.class));

export const Card = slotted('card', cardClasses.root);
export const CardHeader = slotted('card-header', cardClasses.header);
export const CardTitle = slotted('card-title', cardClasses.title);
export const CardDescription = slotted(
  'card-description',
  cardClasses.description
);
export const CardAction = slotted('card-action', cardClasses.action);
export const CardContent = slotted('card-content', cardClasses.content);
export const CardFooter = slotted('card-footer', cardClasses.footer);

export const Skeleton = slotted('skeleton', styles.skeletonClasses);
export const FieldGroup = slotted('field-group', fieldClasses.group);

export const Input = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.input
    .attr('data-slot', 'input')
    .class(cn(styles.inputClasses, options.class));

export const Textarea = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.textarea
    .attr('data-slot', 'textarea')
    .class(cn(styles.textareaClasses, options.class));

export const Label = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.label
    .attr('data-slot', 'label')
    .class(cn(styles.labelClasses, options.class));

export const Separator = <M>(
  h: Html.H<M>,
  options: Styled & {
    readonly orientation?: 'horizontal' | 'vertical' | undefined;
  } = {}
) =>
  h.div
    .attrs({
      'data-slot': 'separator',
      role: 'separator',
      'aria-orientation': options.orientation ?? 'horizontal',
      'data-orientation': options.orientation ?? 'horizontal',
    })
    .class(cn(styles.separatorClasses, options.class));

export const Field = <M>(
  h: Html.H<M>,
  options: Styled & {
    readonly invalid?: boolean | undefined;
  } = {}
) =>
  h.div
    .attrs({
      role: 'group',
      'data-slot': 'field',
      'data-orientation': 'vertical',
      'data-invalid': options.invalid ? 'true' : undefined,
    })
    .class(cn(fieldClasses.root, options.class));

export const FieldLabel = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.label
    .attr('data-slot', 'field-label')
    .class(cn(styles.labelClasses, fieldClasses.label, options.class));

export const FieldDescription = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.p
    .attr('data-slot', 'field-description')
    .class(cn(fieldClasses.description, options.class));

export const FieldError = <M>(h: Html.H<M>, options: Styled = {}) =>
  h.div
    .attrs({ role: 'alert', 'data-slot': 'field-error' })
    .class(cn(fieldClasses.error, options.class));

/** The full-screen wait the app shows for the session and long hand-offs. */
export const GlobalSpinner = <M>(
  h: Html.H<M>,
  options: { readonly appName: string; readonly message: string }
) =>
  h.main.class(spinner.root).children(
    h.div.class(spinner.glow),
    h.div.class(spinner.card).children(
      h.div.class(spinner.badge).children(
        Icon(h, icons.LoaderCircle, {
          class: spinner.spinner,
          strokeWidth: 1.5,
        }),
        Icon(h, icons.ShieldCheck, {
          class: spinner.shield,
          strokeWidth: 1.8,
        })
      ),
      h.div
        .class(spinner.text)
        .children(
          h.p.class(spinner.name).children(options.appName),
          h.p.class(spinner.message).children(options.message)
        )
    )
  );
