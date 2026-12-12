import { Predicate, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Select, SelectEvents, SelectItem } from 'effect/ui/kit';

import { Icon, Label, cn, icons, selectClasses as styles, tw } from '@repo/ui';

const Events = UiSchema.TaggedEnum({ Picked: { value: Schema.String } });
const arrow = tw`z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4`;

/** The parent owns the value. The kit handles keys, focus, and selection. */
export const OptionSelect = Html.component({
  name: 'OptionSelect',
  props: Schema.Struct({
    label: Schema.String,
    hideLabel: Schema.optional(Schema.Boolean),
    value: Schema.NullOr(Schema.String),
    options: Schema.Array(SelectItem),
    placeholder: Schema.optional(Schema.String),
    disabled: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.NullOr(Schema.String)),
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: SelectEvents,
  events: Events,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false }),
    Settled: ($) => $.model,
    Picked: ($, { value }) => {
      const picked = Predicate.isString(value) && value !== '';
      return picked
        ? $.evolve({ open: false }).emit(Events.Picked({ value }))
        : $.model;
    },
  },
  view: (h, { open }) => {
    const { label, hideLabel, value, options, disabled, placeholder, error } =
      h.props;
    const id = h.id('trigger');
    const invalid = Predicate.isNotNullish(error);
    return h
      .div(
        Label(h, { class: hideLabel ? tw`sr-only` : undefined })
          .attr('for', id)
          .children(label),
        Select(h, {
          props: {
            open,
            items: options,
            value,
            id,
            disabled,
            placeholder,
            sideOffset: 4,
          },
          onEmit: (event) => event,
          view: (select) => {
            // Prevent the browser from moving focus back from the aligned popup.
            const trigger = select
              .trigger(
                h.button
                  .attrs({
                    'data-slot': 'select-trigger',
                    'data-size': 'default',
                    'aria-invalid': `${invalid}`,
                  })
                  .class(cn(styles.trigger, 'w-full'))
                  .on('mousedown', () => undefined, {
                    preventDefault: 'always',
                  })
              )
              .children(
                select
                  .value(h.span)
                  .attr('data-slot', 'select-value')
                  .class(styles.value),
                Icon(h, icons.ChevronDown, { class: styles.icon })
              );
            const visible = select.open || select.mounted;
            if (!visible) return h.div(trigger).class('contents');

            const items = options.map(({ value, label }) =>
              select
                .item({
                  element: h.div
                    .attr('data-slot', 'select-item')
                    .class(styles.item),
                  value,
                })
                .children(
                  select.itemText(h.div).class(styles.itemText).children(label),
                  select
                    .itemIndicator({
                      element: h.span.class(styles.itemIndicator),
                      value,
                    })
                    ?.children(
                      Icon(h, icons.Check, { class: tw`pointer-events-none` })
                    )
                )
            );
            const group = h
              .div(items)
              .attrs({ role: 'group', 'data-slot': 'select-group' })
              .class('scroll-my-1 p-1');
            const popup = select
              .popup(h.div)
              .attrs({
                'data-slot': 'select-content',
                'data-align-trigger': 'true',
              })
              .class(styles.popup)
              .children(
                select
                  .scrollUpArrow({
                    element: h.div
                      .attr('data-slot', 'select-scroll-up-button')
                      .class('top-0', arrow),
                  })
                  ?.children(Icon(h, icons.ChevronUp)),
                select.list(h.div).children(group),
                select
                  .scrollDownArrow({
                    element: h.div
                      .attr('data-slot', 'select-scroll-down-button')
                      .class('bottom-0', arrow),
                  })
                  ?.children(Icon(h, icons.ChevronDown))
              );
            return h
              .div(
                trigger,
                select
                  .positioner(h.div)
                  .class('isolate z-50')
                  .style({
                    border: '0',
                    padding: '0',
                    background: 'transparent',
                    overflow: 'visible',
                  })
                  .children(popup)
              )
              .class('contents');
          },
        }),
        invalid ? h.p(error).class('text-xs text-destructive') : null
      )
      .class('flex flex-col gap-1.5');
  },
});
