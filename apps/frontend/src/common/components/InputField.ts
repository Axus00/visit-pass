import type { Validation } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Input, Label, tw } from '@repo/ui';

/** Keep native email validation. Effect UI owns the required marker and errors. */
export const InputField = <M, Name extends string>(
  h: Html.H<M>,
  options: {
    readonly name: Name;
    readonly label: string;
    readonly field: Validation.Field<string | null>;
    readonly onInput: (change: { name: Name; value: string }) => M;
    readonly attrs: Readonly<Record<string, string>>;
    readonly errorText?: string;
  }
) => {
  const { name, label, field, attrs, onInput } = options;
  const id = h.id(name);
  const invalid = field._tag === 'Invalid';
  return h.div
    .class('flex flex-col gap-1.5')
    .attr('data-invalid', invalid ? '' : undefined)
    .children(
      Label(h, { class: tw`gap-1` })
        .attr('for', id)
        .children(
          label,
          field.required && h.span('*').class('text-destructive')
        ),
      Input(h)
        .attrs({
          autocomplete: 'off',
          ...attrs,
          id,
          'aria-invalid': `${invalid}`,
          'aria-required': `${field.required}`,
        })
        .value(field.value ?? '')
        .on('input', ({ value }) => onInput({ name, value })),
      invalid &&
        h
          .p(options.errorText ?? field.errors[0])
          .class('text-xs text-destructive')
    );
};
