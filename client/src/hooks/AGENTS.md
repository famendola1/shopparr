# Client Hooks Guide (`client/src/hooks/AGENTS.md`)

Shared React hooks live here. Today that is the router.

| File | Responsibility |
| :--- | :--- |
| `useAppRouter.ts` | History API routing for `/`, `/items` and `/stores`, plus the navigation metadata. |

## The router

```ts
import { navigate, useAppRouter } from '../hooks/useAppRouter';

const { route } = useAppRouter();   // '/' | '/items' | '/stores'
navigate('/items');                 // adds a history entry and scrolls to the top
navigate('/', { replace: true });   // swaps the current entry instead
```

- `resolveRoute(pathname)` ignores trailing slashes and returns `/` for unknown paths.
- `NAV_ITEMS` holds each route's label, icon, link `id`, tab title and meta description. `navItemFor(route)` looks one up.
- The browser back and forward buttons work, because the hook listens for `popstate`.
- `AppShell` already renders the navigation and `App.tsx` already picks the page, so a page rarely needs this hook. Use `navigate` for a button that jumps to another page.

## Rules

- Export pure helpers (`resolveRoute`) apart from hooks so tests can run them in Node.
- Do not add a router library.
