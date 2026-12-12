import * as Predicate from 'effect/Predicate';
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';

import { Button, Icon, cn, dialogClasses, icons, sheetClasses } from '@repo/ui';

/** One controlled form. On phones only the body scrolls above the action bar. */
export const FormDialog = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string;
    readonly open: boolean;
    readonly mobile: boolean;
    readonly title: string;
    readonly description: string;
    readonly onClose: M;
    readonly onSubmit: M;
    readonly body: View.Children<M, never>;
    readonly pending: boolean;
    readonly submitLabel: string;
    readonly destructive?: boolean;
  }
) =>
  Dialog(h, {
    key: options.key,
    props: { open: options.open },
    onEmit: (event) =>
      event._tag === 'RequestedClose' ? options.onClose : undefined,
    view: (dialog) => {
      const {
        mobile,
        onSubmit,
        body,
        pending,
        onClose,
        submitLabel,
        destructive,
      } = options;
      const slot = mobile ? 'sheet' : 'dialog';
      const styles = mobile ? sheetClasses : dialogClasses;
      const portal = dialog.portal(h.div);
      if (Predicate.isUndefined(portal)) return h.div.class('contents');

      const header = h.div
        .attr('data-slot', `${slot}-header`)
        .class(cn(styles.header, mobile && 'shrink-0 pr-14'))
        .children(
          dialog
            .title(h.h2)
            .attr('data-slot', `${slot}-title`)
            .class(styles.title)
            .children(options.title),
          dialog
            .description(h.p)
            .attr('data-slot', `${slot}-description`)
            .class(styles.description)
            .children(options.description)
        );
      const footer = h.div
        .attr('data-slot', `${slot}-footer`)
        .class(cn(styles.footer, mobile && 'shrink-0 flex-row justify-end'))
        .children(
          Button(h, { variant: 'outline', pending })
            .on('click', onClose)
            .children('Cancelar'),
          Button(h, {
            type: 'submit',
            pending,
            variant: destructive ? 'destructive' : 'default',
          }).children(submitLabel)
        );
      const form = h.form
        .class('contents')
        .on('submit', onSubmit)
        .on(
          'keydown',
          ({ key, ctrl, meta }) => {
            const submitShortcut = key === 'Enter' && (ctrl || meta);
            return submitShortcut ? onSubmit : undefined;
          },
          { preventDefault: true }
        )
        .children(
          mobile
            ? h.div.class('min-h-0 flex-1 overflow-y-auto px-4').children(body)
            : body,
          footer
        );
      const close = dialog
        .close(
          Button(h, { variant: 'ghost', size: 'icon-sm', class: styles.close })
        )
        .attr('data-slot', `${slot}-close`)
        .children(Icon(h, icons.X), h.span('Cerrar').class('sr-only'));

      return h
        .div(
          portal.children(
            dialog
              .backdrop(h.div)
              ?.attr('data-slot', `${slot}-overlay`)
              .class(styles.backdrop),
            dialog
              .popup(h.div)
              .attrs({
                'data-slot': `${slot}-content`,
                'data-side': mobile ? 'bottom' : undefined,
              })
              .class(
                cn(
                  styles.popup,
                  mobile &&
                    'gap-0 rounded-t-2xl data-[side=bottom]:max-h-[calc(100dvh-2.5rem)]'
                )
              )
              .children(header, form, close)
          )
        )
        .class('contents');
    },
  });
