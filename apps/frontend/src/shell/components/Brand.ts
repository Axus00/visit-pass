/**
 * The shell's brand mark and the account avatar: view functions with the
 * React `BrandMark` and `Avatar` markup. The `/app` page parts (title block,
 * metric tiles, empty states) are `#common/components/PageParts`.
 */
import * as Predicate from 'effect/Predicate';
import type { Html } from 'effect/ui/html';
import { Avatar as KitAvatar } from 'effect/ui/kit';

import { Icon, cn, icons } from '@repo/ui';

import { appName } from '#domain/AppName';

/** Shield logo plus the product name, as in the mockups' sidebar header. */
export const BrandMark = <M>(
  h: Html.H<M>,
  options: {
    readonly class?: string | undefined;
    /** `null` hides the subtitle. */
    readonly subtitle?: string | null | undefined;
  } = {}
) => {
  const subtitle = Predicate.isUndefined(options.subtitle)
    ? 'Control de acceso'
    : options.subtitle;

  return h.div
    .class(cn('flex items-center gap-3', options.class))
    .children(
      h.span
        .class(
          'grid size-10 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm'
        )
        .children(Icon(h, icons.ShieldCheck, { class: 'size-5.5' })),
      h.span
        .class('flex min-w-0 flex-col leading-tight')
        .children(
          h.span
            .class('truncate text-lg font-bold tracking-tight')
            .children(appName),
          Predicate.isNotNull(subtitle)
            ? h.span
                .class('truncate text-xs font-medium opacity-70')
                .children(subtitle)
            : null
        )
    );
};

/**
 * Show initials until the profile picture loads, including when it fails.
 * `label` names it for assistive technology.
 */
export const Avatar = <M>(
  h: Html.H<M>,
  options: {
    readonly pictureUrl: string | null;
    readonly initials: string;
    readonly alt: string;
    readonly label?: string | undefined;
    readonly title?: string | undefined;
    readonly class?: string | undefined;
    readonly fallbackClass?: string | undefined;
  }
) =>
  KitAvatar(h, {
    props: {
      src: options.pictureUrl ?? undefined,
      referrerPolicy: 'no-referrer',
    },
    view: (avatar) =>
      avatar
        .root(
          h.span
            .attrs({
              'data-slot': 'avatar',
              'data-size': 'default',
              ...(Predicate.isUndefined(options.label)
                ? {}
                : { 'aria-label': options.label }),
              ...(Predicate.isUndefined(options.title)
                ? {}
                : { title: options.title }),
            })
            .class(
              cn(
                'group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=2xl]:size-16 data-[size=lg]:size-10 data-[size=sm]:size-6 data-[size=xl]:size-12 dark:after:mix-blend-lighten',
                options.class
              )
            )
        )
        .children(
          avatar.image(
            h.img.attrs({
              'data-slot': 'avatar-image',
              class: 'aspect-square size-full rounded-full object-cover',
              alt: options.alt,
            })
          ),
          avatar
            .fallback(
              h.span
                .attr('data-slot', 'avatar-fallback')
                .class(
                  cn(
                    'flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=2xl]/avatar:text-lg group-data-[size=sm]/avatar:text-xs group-data-[size=xl]/avatar:text-base',
                    options.fallbackClass
                  )
                )
            )
            ?.children(options.initials)
        ),
  });
