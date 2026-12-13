import type { Html } from 'effect/ui/html';

import { Icon, icons, tw } from '@repo/ui';

const arrow = tw`grid size-9 place-items-center rounded-full hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none`;

/**
 * PROTOTYPE tooling: the floating bar that cycles a sandbox prototype's
 * `?variant=`. Pair it with `HtmlSubscription.shortcuts` on ← and →. Only
 * sandbox routes draw it, and they are hidden outside the dev server.
 */
export const PrototypeSwitcher = <M>(
  h: Html.H<M>,
  options: {
    readonly variants: ReadonlyArray<{
      readonly key: string;
      readonly name: string;
    }>;
    readonly current: string;
    readonly onPrevious: M;
    readonly onNext: M;
  }
) => {
  const variant =
    options.variants.find(({ key }) => key === options.current) ??
    options.variants[0];
  return h.div
    .attrs({ role: 'toolbar', 'aria-label': 'Variantes del prototipo' })
    .class(
      'fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-[60] flex -translate-x-1/2 items-center gap-1 rounded-full bg-zinc-950 p-1 text-white shadow-2xl ring-1 ring-white/20 lg:bottom-6'
    )
    .children(
      h.button
        .attrs({ type: 'button', 'aria-label': 'Variante anterior' })
        .class(arrow)
        .on('click', options.onPrevious)
        .children(Icon(h, icons.ArrowLeft, { class: tw`size-4` })),
      h.span
        .attr('aria-live', 'polite')
        .class(
          'min-w-40 px-2 text-center text-xs font-semibold whitespace-nowrap'
        )
        .children(variant ? `${variant.key} · ${variant.name}` : ''),
      h.button
        .attrs({ type: 'button', 'aria-label': 'Variante siguiente' })
        .class(arrow)
        .on('click', options.onNext)
        .children(Icon(h, icons.ArrowRight, { class: tw`size-4` }))
    );
};
