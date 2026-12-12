/**
 * `@repo/ui/effect`: the design system for Effect UI views, with no React.
 * Styles come from `@repo/ui/styles`, loaded once by the app's stylesheet.
 * Stateful widgets (dialogs, sheets, menus, tabs, selects, toggle groups,
 * toasts) are the `effect/ui/kit` headless components drawn with the class
 * maps exported here; `ToastRegion` is the app's styled toast region.
 * Load `@repo/ui/effect/styles` after `@repo/ui/styles` for the toasts.
 */
export * from './classes.ts';
export * from './Icon.ts';
export * from './primitives.ts';
export * from './Toaster.ts';
