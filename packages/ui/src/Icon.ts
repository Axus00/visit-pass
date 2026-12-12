/**
 * Lucide icons drawn with `h` builders, with the markup `lucide-react` gives:
 * the same default attributes, `lucide lucide-<name>` classes and
 * `aria-hidden="true"`. Path data comes from the `lucide` package at the
 * version `lucide-react` used, so the shapes match pixel for pixel.
 */
import * as Predicate from 'effect/Predicate';
import type { Html } from 'effect/ui/html';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  DoorOpen,
  Ellipsis,
  House,
  type IconNode,
  Info,
  KeyRound,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  LogOut,
  MailOpen,
  MailQuestionMark,
  Monitor,
  Moon,
  OctagonX,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Trash2,
  TriangleAlert,
  UserPlus,
  UserRound,
  UserX,
  Users,
  X,
} from 'lucide';

/** An icon: its Lucide name, which becomes the `lucide-<name>` class, and its shapes. */
export interface Icon {
  readonly name: string;
  readonly node: IconNode;
}

const icon = (name: string, node: IconNode): Icon => ({ name, node });

/** Every icon the app draws, under the names `lucide-react` exported. */
export const icons = {
  ArrowLeft: icon('arrow-left', ArrowLeft),
  ArrowRight: icon('arrow-right', ArrowRight),
  Building2: icon('building-2', Building2),
  Check: icon('check', Check),
  ChevronDown: icon('chevron-down', ChevronDown),
  ChevronRight: icon('chevron-right', ChevronRight),
  ChevronUp: icon('chevron-up', ChevronUp),
  ChevronsUpDown: icon('chevrons-up-down', ChevronsUpDown),
  CircleAlert: icon('circle-alert', CircleAlert),
  CircleCheck: icon('circle-check', CircleCheck),
  ClipboardCheck: icon('clipboard-check', ClipboardCheck),
  DoorOpen: icon('door-open', DoorOpen),
  Ellipsis: icon('ellipsis', Ellipsis),
  Home: icon('house', House),
  Info: icon('info', Info),
  KeyRound: icon('key-round', KeyRound),
  LayoutDashboard: icon('layout-dashboard', LayoutDashboard),
  Link2: icon('link-2', Link2),
  LoaderCircle: icon('loader-circle', LoaderCircle),
  LogOut: icon('log-out', LogOut),
  MailOpen: icon('mail-open', MailOpen),
  MailQuestion: icon('mail-question-mark', MailQuestionMark),
  Monitor: icon('monitor', Monitor),
  Moon: icon('moon', Moon),
  OctagonX: icon('octagon-x', OctagonX),
  PanelLeft: icon('panel-left', PanelLeft),
  Pencil: icon('pencil', Pencil),
  Plus: icon('plus', Plus),
  RefreshCw: icon('refresh-cw', RefreshCw),
  Search: icon('search', Search),
  Send: icon('send', Send),
  Settings: icon('settings', Settings),
  Shield: icon('shield', Shield),
  ShieldCheck: icon('shield-check', ShieldCheck),
  Sun: icon('sun', Sun),
  Trash2: icon('trash-2', Trash2),
  TriangleAlert: icon('triangle-alert', TriangleAlert),
  UserPlus: icon('user-plus', UserPlus),
  UserRound: icon('user-round', UserRound),
  UserX: icon('user-x', UserX),
  Users: icon('users', Users),
  X: icon('x', X),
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

const shape = <M>(h: Html.H<M>, [tag, attrs]: IconNode[number]) => {
  const values = Object.fromEntries(
    Object.entries(attrs).map(([key, value]) => [key, String(value)])
  );
  switch (tag) {
    case 'circle':
      return h.circle.attrs(values);
    case 'ellipse':
      return h.ellipse.attrs(values);
    case 'line':
      return h.line.attrs(values);
    case 'polyline':
      return h.polyline.attrs(values);
    case 'polygon':
      return h.polygon.attrs(values);
    case 'rect':
      return h.rect.attrs(values);
    default:
      return h.path.attrs(values);
  }
};

/** Draws `icon` as an inline `<svg>`. */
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
      // `lucide-react` joins its classes without merging them.
      class: ['lucide', `lucide-${icon.name}`, options.class ?? '']
        .filter((value) => value !== '')
        .join(' '),
      ...(Predicate.isUndefined(options.label)
        ? { 'aria-hidden': 'true' }
        : { role: 'img', 'aria-label': options.label }),
    })
    .children(icon.node.map((node) => shape(h, node)));
