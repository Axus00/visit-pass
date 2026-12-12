import { Predicate } from 'effect';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { ToastProvider, ToasterRelay } from 'effect/ui/kit';

import { Icon, icons } from './Icon.ts';
import { tw } from './classes.ts';

export const toastTimeout = 4000;
const toastIcons = new Map([
  ['success', icons.CircleCheck],
  ['info', icons.Info],
  ['warning', icons.TriangleAlert],
  ['error', icons.OctagonX],
  ['loading', icons.LoaderCircle],
]);

/** Draw kit notifications with Sonner's positions, stack geometry and rich colors. */
export const ToastRegion = <M, C extends View.Input<M, any>>(
  h: Html.H<M>,
  {
    mobile,
    theme,
    children,
  }: {
    readonly mobile: boolean;
    readonly theme: 'light' | 'dark';
    readonly children: C;
  }
) =>
  ToastProvider(h, {
    props: {
      timeout: toastTimeout,
      limit: 3,
      swipeDirections: mobile ? ['up'] : ['down', 'right'],
    },
    view: (parts) => {
      const position = {
        'data-y-position': mobile ? 'top' : 'bottom',
        'data-x-position': mobile ? 'center' : 'right',
      };
      const viewport = parts
        .viewport(
          h.div.attrs({
            ...position,
            dir: 'ltr',
            class: tw`toaster group`,
            'data-sonner-toaster': 'true',
            'data-sonner-theme': theme,
          })
        )
        .style({
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--front-toast-height': 'var(--toast-frontmost-height, 0px)',
          '--width': '356px',
          '--gap': '14px',
          '--offset-top': mobile ? '48px' : '24px',
          '--offset-right': '24px',
          '--offset-bottom': '24px',
          '--offset-left': '24px',
          '--mobile-offset-top': mobile ? '48px' : '16px',
          '--mobile-offset-right': '16px',
          '--mobile-offset-bottom': '16px',
          '--mobile-offset-left': '16px',
        });
      const toasts = parts.toasts.map((toast, index) => {
        const icon = toastIcons.get(toast.type ?? '');
        const element = h.div.attrs({
          ...position,
          class: mobile ? tw`cn-toast text-base!` : tw`cn-toast`,
          'data-sonner-toast': '',
          'data-styled': 'true',
          'data-mounted': String(toast.transitionStatus !== 'starting'),
          'data-removed': String(toast.transitionStatus === 'ending'),
          'data-visible': String(!toast.limited),
          'data-index': String(index),
          'data-front': String(index === 0),
          'data-dismissible': 'true',
          'data-rich-colors': 'true',
        });
        const content = parts
          .content({ element: h.div.attr('data-content', ''), toast })
          .children(
            parts
              .title({ element: h.div.attr('data-title', ''), toast })
              .children(toast.title ?? ''),
            Predicate.isNotUndefined(toast.description) &&
              parts
                .description({
                  element: h.div.attr('data-description', ''),
                  toast,
                })
                .children(toast.description)
          );
        return parts
          .root({ element, toast })
          .attr('data-expanded', String(parts.expanded))
          .style({
            '--index': String(index),
            '--toasts-before': String(index),
            '--z-index': String(parts.toasts.length - index),
            '--offset':
              'calc(var(--toast-offset-y, 0px) + var(--gap) * var(--index))',
            '--initial-height': 'var(--toast-height, auto)',
          })
          .children(
            icon &&
              h
                .div(
                  Icon(h, icon, {
                    class:
                      toast.type === 'loading'
                        ? tw`size-4 animate-spin`
                        : tw`size-4`,
                  })
                )
                .attr('data-icon', ''),
            content
          );
      });
      return h
        .div(children, ToasterRelay(h, {}), viewport.children(toasts))
        .style({ display: 'contents' });
    },
  });
