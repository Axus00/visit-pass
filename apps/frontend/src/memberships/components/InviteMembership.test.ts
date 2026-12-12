import { describe, expect, it } from 'vitest';

import { InviteForm } from './InviteMembership.ts';

describe('InviteForm', () => {
  const emailField = (email: string) =>
    InviteForm.validate(
      InviteForm.submit(
        InviteForm.init({
          email,
          name: 'Ana',
          role: 'gatekeeper',
          apartmentId: '',
          occupancyType: 'owner',
        })
      )
    ).fields.email;

  it('accepts what the backend schema decodes and answers the message otherwise', () => {
    expect(emailField(' ana@example.org ')._tag).toBe('Valid');
    const invalid = emailField('ana@example');
    expect(invalid._tag === 'Invalid' ? invalid.errors : []).toEqual([
      'Escribe un correo válido.',
    ]);
  });
});
