/**
 * `@repo/ui`: the design system for Effect UI views. Load `@repo/ui/styles`
 * then `@repo/ui/toasts.css` once from the app's stylesheet. Stateful widgets
 * (dialogs, sheets, menus, tabs, selects, toggle groups, toasts) are the
 * `effect/ui/kit` headless components drawn with the class maps exported
 * here; `ToastRegion` is the app's styled toast region.
 */
export * from './classes.ts';
export * from './Icon.ts';
export * from './primitives.ts';
export * from './Toaster.ts';
