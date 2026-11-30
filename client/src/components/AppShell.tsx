import type { MouseEvent, ReactNode } from 'react';
import { NAV_ITEMS, useAppRouter, type AppRoute } from '../hooks/useAppRouter';
import { useApp } from '../state';
import { Icon } from './Icon';

export interface AppShellProps {
  /** Page heading, the only `<h1>` on the page. */
  title: string;
  /** One quiet line under the title, for example a count. */
  subtitle?: ReactNode;
  /** Control on the right of the header, usually one `Button` or `IconButton`. */
  action?: ReactNode;
  children: ReactNode;
}

function BrandMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path
        d="M11.2 13.2C11.2 8.6 20.8 8.6 20.8 13.2"
        fill="none"
        stroke="var(--accent-fg)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6.6 12.6h18.8l-1.9 10a2.6 2.6 0 0 1-2.6 2.1h-9.8a2.6 2.6 0 0 1-2.6-2.1z"
        fill="var(--accent-fg)"
      />
      <path
        d="M12.4 18.4l2.6 2.6 4.8-5.2"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Page frame: the navigation (bottom tab bar on phones, top bar on wide
 * screens), the page header and a centered content column. Every page renders
 * exactly one.
 */
export function AppShell({ title, subtitle, action, children }: AppShellProps) {
  const { route, navigate } = useAppRouter();
  const { entries } = useApp();
  const openCount = entries.reduce((count, entry) => count + (entry.checked ? 0 : 1), 0);

  const go = (event: MouseEvent<HTMLAnchorElement>, to: AppRoute) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };

  return (
    <div className="app">
      <div className="app-bar">
        <div className="app-bar-inner">
          <a id="brand-link" className="brand" href="/" onClick={(event) => go(event, '/')}>
            <BrandMark />
            <span className="brand-name">Shopparr</span>
          </a>
          <nav id="app-nav" className="app-nav" aria-label="Main">
            <ul className="app-nav-list">
              {NAV_ITEMS.map((item) => {
                const current = item.route === route;
                const badge = item.route === '/' && openCount > 0 ? openCount : null;
                return (
                  <li key={item.route} className="app-nav-item">
                    <a
                      id={item.navId}
                      className="nav-link"
                      href={item.route}
                      aria-current={current ? 'page' : undefined}
                      onClick={(event) => go(event, item.route)}
                    >
                      <span className="nav-icon">
                        <Icon name={item.icon} size={22} />
                        {badge !== null ? (
                          <span className="nav-badge num" data-testid="nav-list-count">
                            {badge > 99 ? '99+' : badge}
                            <span className="sr-only"> items to buy</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="nav-label">{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>

      <main id="main" className="page">
        <header className="page-header">
          <div className="page-heading">
            <h1 id="page-title" className="page-title">
              {title}
            </h1>
            {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
          </div>
          {action ? <div className="page-action">{action}</div> : null}
        </header>
        <div className="page-body">{children}</div>
      </main>
    </div>
  );
}
