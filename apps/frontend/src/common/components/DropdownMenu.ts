import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Menu, MenuEvents, MenuProps } from 'effect/ui/kit';

import { cn, menuClasses } from '@repo/ui';

/** Popover reset so only the menu popup draws. */
const menuPositionerClass = cn(
  menuClasses.positioner,
  'm-0 overflow-visible border-0 bg-transparent p-0'
);

const DropdownMenuEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

/** Uncontrolled `Menu` owning `open` and applying `dropdown-menu` slots and classes. */
export const DropdownMenu = Html.component({
  name: 'DropdownMenu',
  props: Schema.Struct({
    items: MenuProps.fields.items,
    disabled: MenuProps.fields.disabled,
    side: MenuProps.fields.side,
    align: MenuProps.fields.align,
    sideOffset: MenuProps.fields.sideOffset,
    popupClass: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: MenuEvents,
  events: DropdownMenuEvents,
}).make({
  init: () => ({ open: false }),
  update: ($, event) => {
    if (event._tag === 'RequestedOpen') return $.evolve({ open: true });
    if (event._tag === 'RequestedClose') return $.evolve({ open: false });
    if (event._tag === 'Picked')
      return $.emit(DropdownMenuEvents.Picked({ value: event.value }));
    return $.model;
  },
  parts: (p, model) => {
    const { popupClass, ...props } = p.props;
    return p.child(Menu, {
      props: { ...props, open: model.open },
      onEmit: (event) => event,
      parts: (menu) => ({
        ...menu,
        shown: menu.open || menu.mounted,
        positioner: p.part(menu.positioner, (b) =>
          b.class(menuPositionerClass)
        ),
        popup: p.part(menu.popup, (b) =>
          b
            .attr('data-slot', 'dropdown-menu-content')
            .class(cn(menuClasses.popup, popupClass))
        ),
        separator: p.part(menu.separator, (b) =>
          b
            .attr('data-slot', 'dropdown-menu-separator')
            .class(menuClasses.separator)
        ),
        radioGroup: p.part(menu.radioGroup, (b) =>
          b.attr('data-slot', 'dropdown-menu-radio-group')
        ),
      }),
    });
  },
});
