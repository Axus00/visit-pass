import { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { ButtonLink } from '@repo/ui/effect';

/** `/app/perfil`: placeholder until the shell port draws the profile. */
export const ProfilePage = <M>(h: Html.H<M>) =>
  h.main.class('mx-auto flex max-w-3xl flex-col gap-4 p-6').children(
    ButtonLink(h, {
      href: AppRoute.AppHome.href(),
      variant: 'ghost',
    }).children('Volver a la app'),
    h.h1.class('text-2xl font-semibold').children('Mi perfil')
  );
