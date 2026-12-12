import type { ComponentProps } from 'react';

import { useFieldContext } from './form-context';
import { getFieldErrorMessage } from './input-field';
import { OptionSelect } from './option-select';

export type SelectFieldProps = Omit<
  ComponentProps<typeof OptionSelect<string>>,
  'value' | 'onValueChange' | 'error'
>;

/** An `OptionSelect` bound to the surrounding form field. */
export function SelectField(props: SelectFieldProps) {
  const field = useFieldContext<string | null>();

  return (
    <OptionSelect
      {...props}
      value={field.state.value}
      onValueChange={field.handleChange}
      error={getFieldErrorMessage(field)}
    />
  );
}
