import type { SVGProps } from 'react';

/** Each icon is one or more stroked paths on a 24 by 24 grid. */
const ICON_PATHS = {
  list: [
    'M3.5 6.6l1.7 1.7 3-3.3',
    'M12 6.5h8.5',
    'M3.5 12.6l1.7 1.7 3-3.3',
    'M12 12.5h8.5',
    'M4 18.5a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0',
    'M12 18.5h8.5',
  ],
  tag: [
    'M3.5 11.9V5.5a2 2 0 0 1 2-2h6.4a2 2 0 0 1 1.4.6l6.9 6.9a2 2 0 0 1 0 2.8l-6.4 6.4a2 2 0 0 1-2.8 0l-6.9-6.9a2 2 0 0 1-.6-1.4z',
    'M8.2 8.2h.01',
  ],
  store: [
    'M4.5 11.5V19A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7.5',
    'M3 8.7l1.7-4.2a1.5 1.5 0 0 1 1.4-1h11.8a1.5 1.5 0 0 1 1.4 1L21 8.7',
    'M3 8.7a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0',
    'M9.5 20.5V16a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v4.5',
  ],
  basket: [
    'M8.2 9.5l2.6-5',
    'M15.8 9.5l-2.6-5',
    'M3.2 9.5h17.6l-1.6 8.9a2 2 0 0 1-2 1.6H6.8a2 2 0 0 1-2-1.6L3.2 9.5z',
    'M9.5 13.3v3',
    'M14.5 13.3v3',
  ],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  check: ['M5 12.6l4.4 4.4L19 7.4'],
  'check-all': ['M2.5 12.8l4 4 8.4-9', 'M12.2 16.2l.6.6 8.7-9.3'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  'chevron-right': ['M9.5 6l6 6-6 6'],
  'chevron-down': ['M6 9.5l6 6 6-6'],
  search: ['M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0', 'M16.2 16.2L20 20'],
  trash: [
    'M4.5 7h15',
    'M9.5 7V5A1.5 1.5 0 0 1 11 3.5h2A1.5 1.5 0 0 1 14.5 5v2',
    'M6.5 7l.8 11.6a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7',
    'M10 11v5.5',
    'M14 11v5.5',
  ],
  edit: ['M4 20l.9-4.4L16.4 4.1a2.1 2.1 0 0 1 3 3L7.9 18.6 4 20z', 'M14.3 6.2l3 3'],
  star: ['M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z'],
  move: ['M4 8h14', 'M14.5 4.5L18 8l-3.5 3.5', 'M20 16H6', 'M9.5 12.5L6 16l3.5 3.5'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  alert: ['M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0', 'M12 7.6v5', 'M12 16.3h.01'],
  info: ['M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0', 'M12 11v5.4', 'M12 7.7h.01'],
  pin: [
    'M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z',
    'M9.8 10.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0',
  ],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof ICON_PATHS;

/** Every icon name, for galleries and tests. */
// eslint-disable-next-line react-refresh/only-export-components
export const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[];

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  /** Width and height in px. Defaults to 20. */
  size?: number;
  /** Fill the shape with the current color (used for the default-store star). */
  filled?: boolean;
  /** Accessible name. Without it the icon is hidden from screen readers. */
  label?: string;
}

/** Inline SVG icon that inherits the text color. */
export function Icon({ name, size = 20, filled = false, label, strokeWidth, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth ?? (name === 'more' ? 2.8 : 1.9)}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
