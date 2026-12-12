import * as Predicate from 'effect/Predicate';
import type { Html } from 'effect/ui/html';

import { Input, Label } from '@repo/ui';

/**
 * A labelled text input with its validation message: the React
 * `Forms.InputField`, with the same markup. `required` only draws the `*`
 * and `aria-required`, as React did; the form's rules decide. Email inputs
 * keep `type="email"`, so the browser's own check still runs on submit.
 */
export const InputField = <M>(
  h: Html.H<M>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly required?: boolean | undefined;
    readonly error: string | null;
    readonly value: string;
    readonly onInput: (value: string) => M;
    /** Plain attributes for the `<input>`: `type`, `placeholder`, `autofocus`, … */
    readonly attrs?: Readonly<Record<string, string>> | undefined;
  }
) => {
  const required = options.required === true;
  const hasError = Predicate.isNotNull(options.error);

  return h.div
    .class('flex flex-col gap-1.5')
    .attrs(hasError ? { 'data-invalid': '' } : {})
    .children(
      Label(h, { class: 'gap-1' })
        .attr('for', options.id)
        .children(
          options.label,
          required ? h.span.class('text-destructive').children('*') : null
        ),
      Input(h)
        .attrs({
          ...options.attrs,
          id: options.id,
          'aria-invalid': `${hasError}`,
          'aria-required': `${required}`,
        })
        .value(options.value)
        .on('input', ({ value }) => options.onInput(value)),
      hasError
        ? h.p.class('text-xs text-destructive').children(options.error)
        : null
    );
};
