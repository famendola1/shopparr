import { useSyncExternalStore } from 'react';
import type { IconName } from '../components/Icon';

export type AppRoute = '/' | '/items' | '/stores';

export interface NavItem {
  route: AppRoute;
  /** Short label shown in the navigation and as the default page title. */
  label: string;
  icon: IconName;
  /** `id` of the navigation link. */
  navId: string;
  /** Browser tab title. */
  title: string;
  /** Meta description for this route. */
  description: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    route: '/',
    label: 'List',
    icon: 'list',
    navId: 'nav-list',
    title: 'Shopparr · List',
    description: 'Your shopping list, grouped by the store you will buy each item at.',
  },
  {
    route: '/items',
    label: 'Items',
    icon: 'tag',
    navId: 'nav-items',
    title: 'Shopparr · Items',
    description: 'Every item Shopparr remembers, with the stores that sell it and their prices.',
  },
  {
    route: '/stores',
    label: 'Stores',
    icon: 'store',
    navId: 'nav-stores',
    title: 'Shopparr · Stores',
    description: 'The stores you shop at and the color each one uses on your list.',
  },
];

/** Maps a URL path to a route. Trailing slashes are ignored; unknown paths fall back to `/`. */
export function resolveRoute(pathname: string): AppRoute {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  const match = NAV_ITEMS.find((item) => item.route === trimmed);
  return match ? match.route : '/';
}

/** The `NAV_ITEMS` entry for a route. */
export function navItemFor(route: AppRoute): NavItem {
  return NAV_ITEMS.find((item) => item.route === route) ?? NAV_ITEMS[0];
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

function getSnapshot(): AppRoute {
  return resolveRoute(window.location.pathname);
}

/**
 * Goes to a route with the History API and scrolls to the top. The browser
 * back button returns to the previous route. Pass `replace` to swap the
 * current history entry instead of adding one.
 */
export function navigate(to: AppRoute, options: { replace?: boolean } = {}): void {
  if (window.location.pathname !== to) {
    if (options.replace) {
      window.history.replaceState(null, '', to);
    } else {
      window.history.pushState(null, '', to);
    }
  }
  for (const listener of listeners) {
    listener();
  }
  window.scrollTo(0, 0);
}

/** The current route, kept in sync with the address bar, plus `navigate`. */
export function useAppRouter(): { route: AppRoute; navigate: typeof navigate } {
  const route = useSyncExternalStore(subscribe, getSnapshot);
  return { route, navigate };
}
