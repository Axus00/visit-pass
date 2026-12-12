import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { Card, Icon, cn, tw } from '@repo/ui';

export const PageHeader = <
  M,
  A extends View.Children<M> = [],
  D extends View.Children<M> = [],
>(
  h: Html.H<M>,
  props: {
    readonly eyebrow?: string | undefined;
    readonly title: string;
    readonly description?: D | undefined;
    readonly actions?: A | undefined;
  }
) => {
  const { eyebrow, title, description, actions } = props;
  const heading = h.div
    .class('flex min-w-0 flex-col gap-1')
    .children(
      eyebrow &&
        h
          .p(eyebrow)
          .class(
            'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
          ),
      h
        .h1(title)
        .class(
          'text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl'
        ),
      description && h.p(description).class('text-sm text-muted-foreground')
    );
  return h.header
    .class('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between')
    .children(
      heading,
      actions &&
        h
          .div(actions)
          .class('flex flex-wrap gap-2 sm:max-w-[50%] sm:justify-end')
    );
};

export const StatCard = <M>(
  h: Html.H<M>,
  props: {
    readonly label: string;
    readonly value: number;
    readonly icon: Icon;
    readonly tone?: 'default' | 'navy' | 'primary' | undefined;
  }
) => {
  const { tone = 'default', label, icon, value } = props;
  const neutral = tone === 'default';
  const caption = h
    .p(label)
    .class(
      'text-[0.65rem] font-semibold tracking-[0.06em] wrap-anywhere uppercase sm:text-xs',
      neutral ? 'text-muted-foreground' : 'opacity-80'
    );
  const badge = h
    .span(Icon(h, icon, { class: tw`size-4.5` }))
    .class(
      'grid size-9 shrink-0 place-items-center rounded-lg',
      neutral ? 'bg-secondary text-primary' : 'bg-white/10 text-current'
    );
  return Card(h, {
    class: cn(
      'relative gap-3 overflow-hidden p-4 sm:p-5',
      tone === 'navy' && 'bg-navy text-navy-foreground ring-0',
      tone === 'primary' && 'bg-primary text-primary-foreground ring-0'
    ),
  }).children(
    h
      .div(caption, badge)
      .class(
        'flex flex-col-reverse items-start justify-between gap-2 sm:flex-row'
      ),
    h
      .p(String(value))
      .class('mt-auto text-4xl font-bold tracking-tight tabular-nums')
  );
};

export const EmptyState = <M, A extends View.Children<M> = []>(
  h: Html.H<M>,
  props: {
    readonly icon: Icon;
    readonly title: string;
    readonly description?: string | undefined;
    readonly action?: A | undefined;
    readonly class?: string | undefined;
  }
) => {
  const { icon, title, description, action } = props;
  const badge = h
    .span(Icon(h, icon, { class: tw`size-5` }))
    .class(
      'grid size-11 place-items-center rounded-full bg-secondary text-primary'
    );
  const text = h.div
    .class('flex flex-col gap-1')
    .children(
      h.p(title).class('font-medium'),
      description &&
        h.p(description).class('max-w-sm text-sm text-muted-foreground')
    );
  return h
    .div(badge, text, action)
    .class(
      cn(
        'flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center',
        props.class
      )
    );
};

export const InitialsAvatar = <M>(
  h: Html.H<M>,
  options: { readonly initials: string; readonly class?: string | undefined }
) =>
  h
    .span(options.initials)
    .attr('aria-hidden', 'true')
    .class(
      cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-primary',
        options.class
      )
    );
