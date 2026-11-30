# Client Package Guide (`client/AGENTS.md`)

This package is the Vite, React 19 and TypeScript frontend for Shopparr. It builds to static files that the server serves.

| Path | Responsibility |
| :--- | :--- |
| `package.json` | Scripts and dependencies. Runtime dependencies are `react`, `react-dom` and the Figtree font. |
| `package-lock.json` | Locked versions. The Dockerfile runs `npm ci`, so commit it with every dependency change. |
| `.npmrc` | Sets `omit-lockfile-registry-resolved=true`, so npm writes the lockfile without registry URLs. |
| `.gitignore` | Ignores logs, `node_modules`, `dist` and editor files. |
| `index.html` | Page shell: title, description, viewport, theme colors, manifest and icon links. |
| `vite.config.ts` | Dev server, the `/api` proxy, and a build step that keeps `public/AGENTS.md` out of `dist/`. |
| `tsconfig.json` | Root project file. It only references `tsconfig.app.json` and `tsconfig.node.json` for `tsc -b`. |
| `tsconfig.app.json` | Typechecks `src/` and `../shared/`. |
| `tsconfig.node.json` | Typechecks `vite.config.ts`. |
| `tsconfig.test.json` | Typechecks `tests/` and what the tests import. |
| `eslint.config.js` | ESLint with the TypeScript, React Hooks and React Refresh rules. |
| `src/` | All application code and styles. Start with `src/AGENTS.md`. |
| `tests/` | `node:test` unit tests for the pure modules in `src/`. |
| `public/` | Files copied to the site root as they are: icons and the web app manifest. |

## Scripts

Run these from `client/`, or with `npm --prefix client` from the repo root.

- `npm run dev`: starts Vite on port 5173. Requests to `/api` go to `http://127.0.0.1:<port>`, where the port is `API_PORT`, else 4322. `API_PORT` is read from the shell or from the repo's `.env`. `PORT` is ignored here, because in `.env` it is the Docker host port.
- `npm run build`: runs `tsc -b`, then `vite build` into `client/dist/`. The Dockerfile calls this. It does not typecheck `tests/`, because the Docker build leaves that folder out.
- `npm run lint`: ESLint over every `.ts` and `.tsx` file.
- `npm run typecheck`: `tsc -b`, then `tsc -p tsconfig.test.json`. This is the only script that typechecks the tests.
- `npm test`: runs `tests/*.test.ts` on Node's test runner through `tsx`. `tsx` is a dev dependency of this package, so the tests do not need `server/` installed.
- `npm run preview`: serves the built bundle.

## Conventions

- Runtime dependencies are `react`, `react-dom` and one font. Do not add a UI kit, a CSS framework, a router library or an icon package.
- The font is Figtree, bundled from `@fontsource-variable/figtree` and imported in `src/main.tsx`. The app makes no request to another host.
- `verbatimModuleSyntax` is on. Import types with `import type`.
- Import from `shared/` with a `.js` extension, for example `import type { Store } from '../../shared/types.js'`. Change `shared/types.ts` only together with the server.
- Styling is plain CSS with the tokens in `src/index.css`. Store colors come from `.tone-<color>` classes, never from inline hex values.
- Every button, link and input has a stable `id` or `data-testid`.
- Write docs and UI copy in plain English with no em-dashes.
- Keep `package-lock.json` committed, because the Dockerfile runs `npm ci`. When a dependency changes, run `npm install` here so `.npmrc` applies and the lockfile stays free of registry URLs.
