import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Select } from 'effect/ui/kit';

import { Icon, Label, cn, icons, selectClasses } from '@repo/ui';

export const OptionSelectOption = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
});
export type OptionSelectOption = typeof OptionSelectOption.Type;

export const OptionSelectProps = Schema.Struct({
  label: Schema.String,
  /** Keeps the label for screen readers only. */
  hideLabel: Schema.optional(Schema.Boolean),
  /** The selected option's value; `null` shows the placeholder. */
  value: Schema.NullOr(Schema.String),
  options: Schema.Array(OptionSelectOption),
  placeholder: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
  /** A validation message under the trigger, which also marks it invalid. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
});
export type OptionSelectProps = typeof OptionSelectProps.Type;

const OptionSelectMessage = UiSchema.TaggedEnum({
  RequestedOpenSelect: {},
  RequestedCloseSelect: {},
  PickedOption: { value: Schema.String },
});

/** The value the user picked; the caller stores it and passes it back as `value`. */
export const OptionSelectEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

/**
 * A labelled single-choice select over a closed list of options: the React
 * `Forms.OptionSelect`, drawn on the kit `Select` with the shadcn classes.
 * The select owns only whether its popup is open; the value is the caller's.
 */
export const OptionSelect = Html.component({
  name: 'OptionSelect',
  props: OptionSelectProps,
  model: Schema.Struct({ open: Schema.Boolean }),
  message: OptionSelectMessage,
  events: OptionSelectEvents,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpenSelect: ($) => $.evolve({ open: true }),
    RequestedCloseSelect: ($) => $.evolve({ open: false }),
    PickedOption: ($, { value }) =>
      $.evolve({ open: false }).emit(OptionSelectEvents.Picked({ value })),
  },
  view: (h, model) => {
    const { props } = h;
    const triggerId = h.id('trigger');
    const error = props.error ?? null;
    const hasError = Predicate.isNotNull(error);

    return h.div.class('flex flex-col gap-1.5').children(
      Label(h, {
        class: props.hideLabel === true ? 'sr-only' : undefined,
      })
        .attr('for', triggerId)
        .children(props.label),
      Select(h, {
        props: {
          open: model.open,
          items: props.options,
          value: props.value,
          id: triggerId,
          disabled: props.disabled === true,
          sideOffset: 4,
          ...(Predicate.isUndefined(props.placeholder)
            ? {}
            : { placeholder: props.placeholder }),
        },
        onEmit: {
          RequestedOpen: () => OptionSelectMessage.RequestedOpenSelect(),
          RequestedClose: () => OptionSelectMessage.RequestedCloseSelect(),
          Picked: ({ value }) =>
            Predicate.isString(value) && value !== ''
              ? OptionSelectMessage.PickedOption({ value })
              : undefined,
          Settled: () => undefined,
        },
        // `contents` keeps the trigger a direct flex item, as React's was;
        // the positioner is a popover in the top layer, out of the flow.
        view: (select) =>
          h.div.class('contents').children(
            select
              .trigger(
                h.button
                  .attrs({
                    'data-slot': 'select-trigger',
                    'data-size': 'default',
                    'aria-invalid': `${hasError}`,
                  })
                  .class(cn(selectClasses.trigger, 'w-full'))
                  // The kit opens on mousedown and focuses the highlighted
                  // option. The browser would then focus the trigger, which
                  // the kit reads as closing an aligned popup, so a mouse
                  // click would open and close it at once. Keeping focus put
                  // lets the popup stay open, as Base UI's did.
                  .on('mousedown', () => undefined, {
                    preventDefault: 'always',
                  })
              )
              .children(
                select
                  .value(h.span)
                  .attr('data-slot', 'select-value')
                  .class(selectClasses.value),
                Icon(h, icons.ChevronDown, { class: selectClasses.icon })
              ),
            select.open || select.mounted
              ? select
                  .positioner(h.div)
                  .class('isolate z-50')
                  .style({
                    border: '0',
                    padding: '0',
                    background: 'transparent',
                    overflow: 'visible',
                  })
                  .children(
                    select
                      .popup(h.div)
                      .attrs({
                        'data-slot': 'select-content',
                        'data-align-trigger': 'true',
                      })
                      .class(selectClasses.popup)
                      .children(
                        select
                          .scrollUpArrow({
                            element: h.div
                              .attr('data-slot', 'select-scroll-up-button')
                              .class(
                                "top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4"
                              ),
                          })
                          ?.children(Icon(h, icons.ChevronUp)),
                        select.list(h.div).children(
                          h.div
                            .attrs({
                              role: 'group',
                              'data-slot': 'select-group',
                            })
                            .class('scroll-my-1 p-1')
                            .children(
                              props.options.map((option) =>
                                select
                                  .item({
                                    element: h.div
                                      .attr('data-slot', 'select-item')
                                      .class(selectClasses.item),
                                    value: option.value,
                                  })
                                  .children(
                                    select
                                      .itemText(h.div)
                                      .class(selectClasses.itemText)
                                      .children(option.label),
                                    select
                                      .itemIndicator({
                                        element: h.span.class(
                                          selectClasses.itemIndicator
                                        ),
                                        value: option.value,
                                      })
                                      ?.children(
                                        Icon(h, icons.Check, {
                                          class: 'pointer-events-none',
                                        })
                                      )
                                  )
                              )
                            )
                        ),
                        select
                          .scrollDownArrow({
                            element: h.div
                              .attr('data-slot', 'select-scroll-down-button')
                              .class(
                                "bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4"
                              ),
                          })
                          ?.children(Icon(h, icons.ChevronDown))
                      )
                  )
              : null
          ),
      }),
      hasError ? h.p.class('text-xs text-destructive').children(error) : null
    );
  },
});
