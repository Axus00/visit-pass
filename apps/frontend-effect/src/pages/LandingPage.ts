import { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { ButtonLink } from '@repo/ui/effect';

import { appName } from '#domain/AppName';
import { fallbackReturnTo } from '#domain/ReturnTo';

/**
 * `/`: placeholder until the shell port draws the landing page. Its links are
 * the real ones.
 */
export const LandingPage = <M>(h: Html.H<M>) =>
  h.main
    .class('mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 p-6')
    .children(
      h.h1.class('text-4xl font-bold tracking-tight').children(appName),
      h.div.class('flex gap-3').children(
        ButtonLink(h, {
          href: AppRoute.SignIn.href({
            search: { returnTo: fallbackReturnTo },
          }),
        }).children('Iniciar sesión'),
        ButtonLink(h, {
          href: AppRoute.SignUp.href({
            search: { returnTo: fallbackReturnTo },
          }),
          variant: 'outline',
        }).children('Crear cuenta')
      )
    );
