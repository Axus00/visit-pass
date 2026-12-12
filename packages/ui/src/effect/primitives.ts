/**
 * Stateless view functions for the app's design system. Each returns the
 * builder of its root element, so the caller chains attributes and children:
 * `Button(h, { variant: 'outline' }).on('click', …).children('Cancel')`.
 * They carry the `data-slot` attributes the React components wrote, because
 * the shared classes select on them.
 */
import type { Html } from 'effect/ui/html';

import { Icon, icons } from './Icon.ts';
import {
  type BadgeVariants,
  type ButtonVariants,
  badgeVariants,
  buttonVariants,
  cardClasses,
  cn,
  fieldClasses,
  globalSpinnerClasses,
  inputClasses,
  labelClasses,
  separatorClasses,
  skeletonClasses,
  textareaClasses,
} from './classes.ts';

export interface ButtonOptions extends ButtonVariants {
  readonly class?: string | undefined;
  /**
   * A Command of this button is running: the button is disabled, so a
   * second press or Enter can't submit it twice.
   */
  readonly pending?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  /** Defaults to `button`, so a button inside a form never submits it by accident. */
  readonly type?: 'button' | 'submit' | 'reset' | undefined;
}

/** A `<button>` styled as the React `Button`. */
export const Button = <M>(h: Html.H<M>, options: ButtonOptions = {}) =>
  h.button
    .attrs({ 'data-slot': 'button', type: options.type ?? 'button' })
    .class(
      cn(
        buttonVariants({ variant: options.variant, size: options.size }),
        options.class
      )
    )
    .disabled(options.disabled === true || options.pending === true);

/** An `<a>` styled as a button: the React `Button` with `render={<Link/>}`. */
export const ButtonLink = <M>(
  h: Html.H<M>,
  options: ButtonVariants & {
    readonly href: string;
    readonly class?: string | undefined;
  }
) =>
  h.a
    .attrs({ 'data-slot': 'button', href: options.href })
    .class(
      cn(
        buttonVariants({ variant: options.variant, size: options.size }),
        options.class
      )
    );

/** A `<span>` badge. */
export const Badge = <M>(
  h: Html.H<M>,
  options: BadgeVariants & { readonly class?: string | undefined } = {}
) =>
  h.span
    .attrs({
      'data-slot': 'badge',
      'data-variant': options.variant ?? 'default',
    })
    .class(cn(badgeVariants({ variant: options.variant }), options.class));

const slotted =
  <K extends keyof typeof cardClasses>(slot: string, key: K) =>
  <M>(h: Html.H<M>, options: { readonly class?: string | undefined } = {}) =>
    h.div.attr('data-slot', slot).class(cn(cardClasses[key], options.class));

/** A card. Set `data-size="sm"` for the small card. */
export const Card = slotted('card', 'root');
export const CardHeader = slotted('card-header', 'header');
export const CardTitle = slotted('card-title', 'title');
export const CardDescription = slotted('card-description', 'description');
export const CardAction = slotted('card-action', 'action');
export const CardContent = slotted('card-content', 'content');
export const CardFooter = slotted('card-footer', 'footer');

/** An `<input>`. Use `.value(…)` and `.on('input', …)`, or the kit `Input` with `element`. */
export const Input = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) => h.input.attr('data-slot', 'input').class(cn(inputClasses, options.class));

export const Textarea = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.textarea
    .attr('data-slot', 'textarea')
    .class(cn(textareaClasses, options.class));

export const Label = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) => h.label.attr('data-slot', 'label').class(cn(labelClasses, options.class));

export const Skeleton = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.div.attr('data-slot', 'skeleton').class(cn(skeletonClasses, options.class));

export const Separator = <M>(
  h: Html.H<M>,
  options: {
    readonly orientation?: 'horizontal' | 'vertical' | undefined;
    readonly class?: string | undefined;
  } = {}
) =>
  h.div
    .attrs({
      'data-slot': 'separator',
      role: 'separator',
      'aria-orientation': options.orientation ?? 'horizontal',
      'data-orientation': options.orientation ?? 'horizontal',
    })
    .class(cn(separatorClasses, options.class));

/** The vertical field wrapper; `invalid` sets `data-invalid` as the React `Field` did. */
export const Field = <M>(
  h: Html.H<M>,
  options: {
    readonly invalid?: boolean | undefined;
    readonly class?: string | undefined;
  } = {}
) =>
  h.div
    .attrs({
      role: 'group',
      'data-slot': 'field',
      'data-orientation': 'vertical',
      ...(options.invalid === true ? { 'data-invalid': 'true' } : {}),
    })
    .class(cn(fieldClasses.root, options.class));

export const FieldLabel = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.label
    .attr('data-slot', 'field-label')
    .class(cn(labelClasses, fieldClasses.label, options.class));

export const FieldDescription = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.p
    .attr('data-slot', 'field-description')
    .class(cn(fieldClasses.description, options.class));

/** A field's error, announced with `role="alert"` as the React `FieldError` was. */
export const FieldError = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.div
    .attrs({ role: 'alert', 'data-slot': 'field-error' })
    .class(cn(fieldClasses.error, options.class));

export const FieldGroup = <M>(
  h: Html.H<M>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.div
    .attr('data-slot', 'field-group')
    .class(cn(fieldClasses.group, options.class));

/** The full-screen wait the app shows for the session and long hand-offs. */
export const GlobalSpinner = <M>(
  h: Html.H<M>,
  options: { readonly appName: string; readonly message: string }
) =>
  h.main.class(globalSpinnerClasses.root).children(
    h.div.class(globalSpinnerClasses.glow),
    h.div.class(globalSpinnerClasses.card).children(
      h.div.class(globalSpinnerClasses.badge).children(
        Icon(h, icons.LoaderCircle, {
          class: globalSpinnerClasses.spinner,
          strokeWidth: 1.5,
        }),
        Icon(h, icons.ShieldCheck, {
          class: globalSpinnerClasses.shield,
          strokeWidth: 1.8,
        })
      ),
      h.div
        .class(globalSpinnerClasses.text)
        .children(
          h.p.class(globalSpinnerClasses.name).children(options.appName),
          h.p.class(globalSpinnerClasses.message).children(options.message)
        )
    )
  );
