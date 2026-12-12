import { createFormHook } from '@tanstack/react-form';

import { fieldContext, formContext } from './form-context';
import { InputField } from './input-field';
import { SelectField } from './select-field';
import { TextareaField } from './textarea-field';

export const { useAppForm } = createFormHook({
  fieldComponents: { InputField, SelectField, TextareaField },
  formComponents: {},
  fieldContext,
  formContext,
});
