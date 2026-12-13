import * as Predicate from 'effect/Predicate';
import type { Html } from 'effect/ui/html';
import * as Lucide from 'lucide';

/** Prepare Lucide's SVG attributes once, keeping static imports for tree shaking. */
const icon = (name: string, shapes: Lucide.IconNode) => ({
  name,
  shapes: shapes.map(([tag, attrs]) => ({
    tag,
    attrs: Object.fromEntries(
      Object.entries(attrs).map(([key, value]) => [key, String(value)])
    ),
  })),
});
export type Icon = ReturnType<typeof icon>;

export const icons = {
  ArrowLeft: icon('arrow-left', Lucide.ArrowLeft),
  ArrowRight: icon('arrow-right', Lucide.ArrowRight),
  Building2: icon('building-2', Lucide.Building2),
  Check: icon('check', Lucide.Check),
  // PROTOTYPE (prototype/editar-autorizacion): icons for the edit prototype.
  Timer: icon('timer', Lucide.Timer),
  PartyPopper: icon('party-popper', Lucide.PartyPopper),
  HardHat: icon('hard-hat', Lucide.HardHat),
  Bell: icon('bell', Lucide.Bell),
  Star: icon('star', Lucide.Star),
  SendHorizontal: icon('send-horizontal', Lucide.SendHorizontal),
  Copy: icon('copy', Lucide.Copy),
  LogIn: icon('log-in', Lucide.LogIn),
  Lock: icon('lock', Lucide.Lock),
  Undo2: icon('undo-2', Lucide.Undo2),
  CalendarDays: icon('calendar-days', Lucide.CalendarDays),
  CalendarClock: icon('calendar-clock', Lucide.CalendarClock),
  History: icon('history', Lucide.History),
  Clock: icon('clock', Lucide.Clock),
  Download: icon('download', Lucide.Download),
  SlidersHorizontal: icon('sliders-horizontal', Lucide.SlidersHorizontal),
  ChevronLeft: icon('chevron-left', Lucide.ChevronLeft),
  MessageCircle: icon('message-circle', Lucide.MessageCircle),
  ChevronDown: icon('chevron-down', Lucide.ChevronDown),
  ChevronRight: icon('chevron-right', Lucide.ChevronRight),
  ChevronUp: icon('chevron-up', Lucide.ChevronUp),
  ChevronsUpDown: icon('chevrons-up-down', Lucide.ChevronsUpDown),
  CircleAlert: icon('circle-alert', Lucide.CircleAlert),
  CircleCheck: icon('circle-check', Lucide.CircleCheck),
  ClipboardCheck: icon('clipboard-check', Lucide.ClipboardCheck),
  DoorOpen: icon('door-open', Lucide.DoorOpen),
  Ellipsis: icon('ellipsis', Lucide.Ellipsis),
  Home: icon('house', Lucide.House),
  Info: icon('info', Lucide.Info),
  KeyRound: icon('key-round', Lucide.KeyRound),
  LayoutDashboard: icon('layout-dashboard', Lucide.LayoutDashboard),
  Link2: icon('link-2', Lucide.Link2),
  LoaderCircle: icon('loader-circle', Lucide.LoaderCircle),
  LogOut: icon('log-out', Lucide.LogOut),
  MailOpen: icon('mail-open', Lucide.MailOpen),
  MailQuestion: icon('mail-question-mark', Lucide.MailQuestionMark),
  Monitor: icon('monitor', Lucide.Monitor),
  Moon: icon('moon', Lucide.Moon),
  OctagonX: icon('octagon-x', Lucide.OctagonX),
  PanelLeft: icon('panel-left', Lucide.PanelLeft),
  Pencil: icon('pencil', Lucide.Pencil),
  Plus: icon('plus', Lucide.Plus),
  RefreshCw: icon('refresh-cw', Lucide.RefreshCw),
  Search: icon('search', Lucide.Search),
  Send: icon('send', Lucide.Send),
  Settings: icon('settings', Lucide.Settings),
  Shield: icon('shield', Lucide.Shield),
  ShieldCheck: icon('shield-check', Lucide.ShieldCheck),
  Sun: icon('sun', Lucide.Sun),
  Trash2: icon('trash-2', Lucide.Trash2),
  TriangleAlert: icon('triangle-alert', Lucide.TriangleAlert),
  UserPlus: icon('user-plus', Lucide.UserPlus),
  UserRound: icon('user-round', Lucide.UserRound),
  UserX: icon('user-x', Lucide.UserX),
  Users: icon('users', Lucide.Users),
  X: icon('x', Lucide.X),
} as const;

export interface IconOptions {
  /** Classes after `lucide lucide-<name>`, as `className` was. */
  readonly class?: string | undefined;
  /** Defaults to 2, Lucide's default. */
  readonly strokeWidth?: number | undefined;
  /**
   * An accessible name. Without one the icon is decorative and gets
   * `aria-hidden="true"`, as `lucide-react` does.
   */
  readonly label?: string | undefined;
}

export const Icon = <M>(h: Html.H<M>, icon: Icon, options: IconOptions = {}) =>
  h.svg
    .attrs({
      xmlns: 'http://www.w3.org/2000/svg',
      width: '24',
      height: '24',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': String(options.strokeWidth ?? 2),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': Predicate.isUndefined(options.label) ? 'true' : undefined,
      role: Predicate.isUndefined(options.label) ? undefined : 'img',
      'aria-label': options.label,
    })
    .class('lucide', `lucide-${icon.name}`, options.class)
    .children(
      icon.shapes.map(({ tag, attrs }) => {
        switch (tag) {
          case 'circle':
          case 'ellipse':
          case 'line':
          case 'polyline':
          case 'polygon':
          case 'rect':
            return h[tag].attrs(attrs);
          default:
            return h.path.attrs(attrs);
        }
      })
    );
