/*
 * PROTOTYPE tooling: the floating bar that cycles a prototype's variants and
 * picks its scenarios. Only `/sandbox` routes draw it, and those exist in
 * development builds only.
 */
import type { Html } from 'effect/ui/html';

import { Icon, cn, icons, tw } from '@repo/ui';

export interface SwitcherChoice<K extends string> {
  readonly key: K;
  readonly label: string;
}

const chip = tw`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors`;

/** Arrows around the current variant, then any rows of choices. */
export const PrototypeSwitcher = <M>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly onPrevious: M;
    readonly onNext: M;
    readonly rows: ReadonlyArray<{
      readonly name: string;
      readonly current: string;
      readonly choices: ReadonlyArray<SwitcherChoice<string>>;
      readonly onPick: (key: string) => M;
    }>;
  }
) =>
  h.div
    .attrs({ role: 'toolbar', 'aria-label': 'Prototipo' })
    .class(
      'fixed bottom-3 left-1/2 z-[60] flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-fuchsia-950/95 px-2 py-1.5 text-white shadow-2xl ring-2 ring-fuchsia-400/60 backdrop-blur'
    )
    .children(
      h.div.class('flex items-center gap-1').children(
        h.button
          .attrs({ type: 'button', 'aria-label': 'Variante anterior' })
          .class(
            'grid size-7 place-items-center rounded-full hover:bg-white/15'
          )
          .on('click', options.onPrevious)
          .children(Icon(h, icons.ArrowLeft, { class: tw`size-4` })),
        h.span
          .class('px-1 text-sm font-semibold whitespace-nowrap')
          .children(options.label),
        h.button
          .attrs({ type: 'button', 'aria-label': 'Variante siguiente' })
          .class(
            'grid size-7 place-items-center rounded-full hover:bg-white/15'
          )
          .on('click', options.onNext)
          .children(Icon(h, icons.ArrowRight, { class: tw`size-4` }))
      ),
      options.rows.map((row) =>
        h.div
          .key(row.name)
          .attrs({ role: 'group', 'aria-label': row.name })
          .class(
            'flex flex-wrap items-center gap-1 border-l border-white/20 pl-1.5'
          )
          .children(
            row.choices.map(({ key, label }) =>
              h.button
                .key(key)
                .attrs({
                  type: 'button',
                  'aria-pressed': `${key === row.current}`,
                })
                .class(
                  cn(
                    chip,
                    key === row.current
                      ? 'bg-fuchsia-300 text-fuchsia-950'
                      : 'bg-white/10 hover:bg-white/20'
                  )
                )
                .on('click', row.onPick(key))
                .children(label)
            )
          )
      )
    );
