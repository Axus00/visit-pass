/**
 * The app's toast region: the kit's `ToastProvider` drawn with Sonner's
 * markup, so Sonner's own stylesheet (`@repo/ui/toasts.css`, vendored from
 * Sonner 2.0.8) and the React `Toaster` settings apply: rich colors, the
 * Lucide icons, desktop bottom-right and mobile top-center 48 px below the
 * header with `text-base`, and a 4 s timeout.
 *
 * Senders post with `$.send(ToastProvider, { _tag: 'RequestedAdd', toast })`
 * from a component below the provider, or through the kit `Toaster` service
 * from a Command body. `type` is `success`, `error`, `info`, `warning`,
 * `loading` or absent.
 */
import * as Predicate from 'effect/Predicate';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { ToastProvider, ToasterRelay } from 'effect/ui/kit';

import { Icon, icons } from './Icon.ts';

/** Sonner's default duration, which the React app kept. */
export const toastTimeout = 4000;

/** Sonner's `toastOptions.style`-free defaults that the React `Toaster` set. */
const toasterStyle = (mobile: boolean): Record<string, string> => ({
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius)',
  '--front-toast-height': 'var(--toast-frontmost-height, 0px)',
  '--width': '356px',
  '--gap': '14px',
  ...(mobile
    ? {
        '--offset-top': '48px',
        '--offset-right': '24px',
        '--offset-bottom': '24px',
        '--offset-left': '24px',
        '--mobile-offset-top': '48px',
        '--mobile-offset-right': '16px',
        '--mobile-offset-bottom': '16px',
        '--mobile-offset-left': '16px',
      }
    : {
        '--offset-top': '24px',
        '--offset-right': '24px',
        '--offset-bottom': '24px',
        '--offset-left': '24px',
        '--mobile-offset-top': '16px',
        '--mobile-offset-right': '16px',
        '--mobile-offset-bottom': '16px',
        '--mobile-offset-left': '16px',
      }),
});

const toastIcon = <M>(h: Html.H<M>, type: string | undefined) => {
  switch (type) {
    case 'success':
      return Icon(h, icons.CircleCheck, { class: 'size-4' });
    case 'info':
      return Icon(h, icons.Info, { class: 'size-4' });
    case 'warning':
      return Icon(h, icons.TriangleAlert, { class: 'size-4' });
    case 'error':
      return Icon(h, icons.OctagonX, { class: 'size-4' });
    case 'loading':
      return Icon(h, icons.LoaderCircle, { class: 'size-4 animate-spin' });
    default:
      return null;
  }
};

/**
 * The toast region around the app. Every component in `children` can post
 * with `$.send(ToastProvider, …)`, and services below the provider post
 * through the kit `Toaster` service, which the root provides with
 * `Component.provide(Toaster.layer)`.
 */
export const ToastRegion = <M, C extends View.Input<M, any>>(
  h: Html.H<M>,
  options: {
    readonly mobile: boolean;
    readonly theme: 'light' | 'dark';
    /** The app: one node, usually the current page. */
    readonly children: C;
  }
) =>
  ToastProvider(h, {
    props: { timeout: toastTimeout, limit: 3 },
    view: (parts) =>
      h.div.style({ display: 'contents' }).children(
        options.children,
        ToasterRelay(h, {}),
        parts
          .viewport(
            h.div.attrs({
              dir: 'ltr',
              class: 'toaster group',
              'data-sonner-toaster': 'true',
              'data-sonner-theme': options.theme,
              'data-y-position': options.mobile ? 'top' : 'bottom',
              'data-x-position': options.mobile ? 'center' : 'right',
            })
          )
          .style(toasterStyle(options.mobile))
          .children(
            parts.toasts.map((toast, index) =>
              parts
                .root({
                  element: h.div.attrs({
                    class: options.mobile ? 'cn-toast text-base!' : 'cn-toast',
                    'data-sonner-toast': '',
                    'data-styled': 'true',
                    'data-mounted': String(
                      toast.transitionStatus !== 'starting'
                    ),
                    'data-removed': String(toast.transitionStatus === 'ending'),
                    'data-visible': String(!toast.limited),
                    'data-y-position': options.mobile ? 'top' : 'bottom',
                    'data-x-position': options.mobile ? 'center' : 'right',
                    'data-index': String(index),
                    'data-front': String(index === 0),
                    'data-dismissible': 'true',
                    'data-rich-colors': 'true',
                  }),
                  toast,
                })
                .style({
                  '--index': String(index),
                  '--toasts-before': String(index),
                  '--z-index': String(parts.toasts.length - index),
                  '--offset': 'var(--toast-offset-y, 0px)',
                  '--initial-height': 'var(--toast-height, auto)',
                })
                .children(
                  Predicate.isNull(toastIcon(h, toast.type))
                    ? null
                    : h.div
                        .attr('data-icon', '')
                        .children(toastIcon(h, toast.type)),
                  parts
                    .content({ element: h.div.attr('data-content', ''), toast })
                    .children(
                      parts
                        .title({ element: h.div.attr('data-title', ''), toast })
                        .children(toast.title ?? ''),
                      Predicate.isUndefined(toast.description)
                        ? null
                        : parts
                            .description({
                              element: h.div.attr('data-description', ''),
                              toast,
                            })
                            .children(toast.description)
                    )
                )
            )
          )
      ),
  });
