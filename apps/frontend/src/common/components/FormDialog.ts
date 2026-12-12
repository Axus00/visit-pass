import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';

import { Button, Icon, cn, dialogClasses, icons, sheetClasses } from '@repo/ui';

/**
 * A dialog that holds a form: the React `CommonUI.FormDialog`. Desktop draws
 * a centered dialog; `mobile` draws a bottom sheet whose body scrolls while
 * the actions stay reachable above the safe area. Enter submits through the
 * form, and Ctrl/Cmd+Enter submits from anywhere inside it, even while the
 * submit button is disabled, so the caller ignores `onSubmit` while pending.
 * Escape, the close button and a press outside send `onClose`; the dialog
 * stays open until the caller's `open` changes. Mark the field to focus first
 * with `autofocus`.
 */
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
    readonly actions: View.Children<M, never>;
  }
) => {
  const form = (children: View.Children<M, never>) =>
    h.form
      .class('contents')
      .on('submit', options.onSubmit)
      .on(
        'keydown',
        ({ key, ctrl, meta }) =>
          key === 'Enter' && (ctrl || meta) ? options.onSubmit : undefined,
        { preventDefault: true }
      )
      .children(children);

  return Dialog(h, {
    key: options.key,
    props: { open: options.open },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => options.onClose,
      Settled: () => undefined,
    },
    view: (dialog) => {
      const closeButton = (slot: string) =>
        dialog
          .close(
            Button(h, {
              variant: 'ghost',
              size: 'icon-sm',
              class: 'absolute top-4 right-4',
            })
          )
          .attr('data-slot', slot)
          .children(
            Icon(h, icons.X),
            h.span.class('sr-only').children('Cerrar')
          );

      // The portal is a popover in the top layer, absent while closed; the
      // `contents` holder adds no box, so the caller's layout is unchanged.
      const holder = h.div.class('contents');

      if (options.mobile)
        return holder.children(
          dialog.portal(h.div)?.children(
            dialog
              .backdrop(h.div)
              ?.attr('data-slot', 'sheet-overlay')
              .class(sheetClasses.backdrop),
            dialog
              .popup(h.div)
              .attrs({ 'data-slot': 'sheet-content', 'data-side': 'bottom' })
              .class(
                cn(
                  sheetClasses.popup,
                  'gap-0 rounded-t-2xl data-[side=bottom]:max-h-[calc(100dvh-2.5rem)]'
                )
              )
              .children(
                h.div
                  .attr('data-slot', 'sheet-header')
                  .class(cn(sheetClasses.header, 'shrink-0 pr-14'))
                  .children(
                    dialog
                      .title(h.h2)
                      .attr('data-slot', 'sheet-title')
                      .class(sheetClasses.title)
                      .children(options.title),
                    dialog
                      .description(h.p)
                      .attr('data-slot', 'sheet-description')
                      .class(sheetClasses.description)
                      .children(options.description)
                  ),
                form([
                  h.div
                    .class('min-h-0 flex-1 overflow-y-auto px-4')
                    .children(options.body),
                  h.div
                    .attr('data-slot', 'sheet-footer')
                    .class(
                      cn(sheetClasses.footer, 'shrink-0 flex-row justify-end')
                    )
                    .children(options.actions),
                ]),
                closeButton('sheet-close')
              )
          )
        );

      return holder.children(
        dialog.portal(h.div)?.children(
          dialog
            .backdrop(h.div)
            ?.attr('data-slot', 'dialog-overlay')
            .class(dialogClasses.backdrop),
          dialog
            .popup(h.div)
            .attr('data-slot', 'dialog-content')
            .class(dialogClasses.popup)
            .children(
              h.div
                .attr('data-slot', 'dialog-header')
                .class(dialogClasses.header)
                .children(
                  dialog
                    .title(h.h2)
                    .attr('data-slot', 'dialog-title')
                    .class(dialogClasses.title)
                    .children(options.title),
                  dialog
                    .description(h.p)
                    .attr('data-slot', 'dialog-description')
                    .class(dialogClasses.description)
                    .children(options.description)
                ),
              form([
                ...options.body,
                h.div
                  .attr('data-slot', 'dialog-footer')
                  .class(dialogClasses.footer)
                  .children(options.actions),
              ]),
              closeButton('dialog-close')
            )
        )
      );
    },
  });
};
