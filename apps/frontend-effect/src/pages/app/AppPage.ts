import { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { ButtonLink } from '@repo/ui/effect';

/** `/app`: placeholder until the memberships port draws the unit access screen. */
export const AppPage = <M>(h: Html.H<M>) =>
  h.main.class('mx-auto flex max-w-3xl flex-col gap-4 p-6').children(
    h.h1.class('text-2xl font-semibold').children('Tu acceso'),
    ButtonLink(h, {
      href: AppRoute.Profile.href(),
      variant: 'outline',
    }).children('Mi perfil'),
    ButtonLink(h, {
      href: AppRoute.SignOut.href(),
      variant: 'ghost',
    }).children('Cerrar sesión')
  );
