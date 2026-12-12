/**
 * Stateless page pieces of the `/app` screens, ported from the React
 * `page.components.tsx` with the same classes, so they draw the same pixels.
 */
import * as Predicate from 'effect/Predicate';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Card, Icon, cn } from '@repo/ui';

/** Title block at the top of every panel page. */
export const PageHeader = <
  M,
  A extends View.Children<M> = [],
  D extends View.Children<M> = [],
>(
  h: Html.H<M>,
  options: {
    readonly eyebrow?: string | undefined;
    readonly title: string;
    readonly description?: D | undefined;
    readonly actions?: A | undefined;
  }
) =>
  h.header
    .class('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between')
    .children(
      h.div
        .class('flex min-w-0 flex-col gap-1')
        .children(
          Predicate.isUndefined(options.eyebrow)
            ? null
            : h.p
                .class(
                  'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                )
                .children(options.eyebrow),
          h.h1
            .class(
              'text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl'
            )
            .children(options.title),
          Predicate.isUndefined(options.description)
            ? null
            : h.p
                .class('text-sm text-muted-foreground')
                .children(options.description)
        ),
      Predicate.isUndefined(options.actions)
        ? null
        : h.div
            .class('flex flex-wrap gap-2 sm:max-w-[50%] sm:justify-end')
            .children(options.actions)
    );

/** Metric tile with an uppercase label and a large number. */
export const StatCard = <M>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly value: number;
    readonly icon: Icon;
    readonly tone?: 'default' | 'navy' | 'primary' | undefined;
  }
) => {
  const tone = options.tone ?? 'default';
  return Card(h, {
    class: cn(
      'relative gap-3 overflow-hidden p-4 sm:p-5',
      tone === 'navy' && 'bg-navy text-navy-foreground ring-0',
      tone === 'primary' && 'bg-primary text-primary-foreground ring-0'
    ),
  }).children(
    h.div
      .class(
        'flex flex-col-reverse items-start justify-between gap-2 sm:flex-row'
      )
      .children(
        h.p
          .class(
            cn(
              'text-[0.65rem] font-semibold tracking-[0.06em] wrap-anywhere uppercase sm:text-xs',
              tone === 'default' ? 'text-muted-foreground' : 'opacity-80'
            )
          )
          .children(options.label),
        h.span
          .class(
            cn(
              'grid size-9 shrink-0 place-items-center rounded-lg',
              tone === 'default'
                ? 'bg-secondary text-primary'
                : 'bg-white/10 text-current'
            )
          )
          .children(Icon(h, options.icon, { class: 'size-4.5' }))
      ),
    h.p
      .class('mt-auto text-4xl font-bold tracking-tight tabular-nums')
      .children(String(options.value))
  );
};

/** A dashed box that says why a list is empty, with an optional action. */
export const EmptyState = <M, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly icon: Icon;
    readonly title: string;
    readonly description?: string | undefined;
    readonly action?: A | undefined;
    readonly class?: string | undefined;
  }
) =>
  h.div
    .class(
      cn(
        'flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center',
        options.class
      )
    )
    .children(
      h.span
        .class(
          'grid size-11 place-items-center rounded-full bg-secondary text-primary'
        )
        .children(Icon(h, options.icon, { class: 'size-5' })),
      h.div
        .class('flex flex-col gap-1')
        .children(
          h.p.class('font-medium').children(options.title),
          Predicate.isUndefined(options.description)
            ? null
            : h.p
                .class('max-w-sm text-sm text-muted-foreground')
                .children(options.description)
        ),
      options.action ?? null
    );

/** Identifies a Membresía using the name recorded in the unit. */
export const InitialsAvatar = <M>(
  h: Html.H<M>,
  options: { readonly initials: string; readonly class?: string | undefined }
) =>
  h.span
    .attr('aria-hidden', 'true')
    .class(
      cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-primary',
        options.class
      )
    )
    .children(options.initials);
