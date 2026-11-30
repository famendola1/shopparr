# Root Directory Guide (`AGENTS.md`)

Shopparr is a self-hosted shopping list web app, grouped by store, packaged as one Docker container. Every folder in this repository keeps its own `AGENTS.md`. Update the one next to any file you add, rename or remove.

| Path | Responsibility |
| :--- | :--- |
| `README.md` | For people who run the app: quick start, how the app behaves, configuration, API overview. |
| `package.json` | Root scripts that drive `server/` and `client/`. It has no dependencies of its own. |
| `Dockerfile` | Three-stage `node:22-alpine` build: client bundle, server compile, small runtime image. |
| `docker-compose.yml` | Runs the one container on port 4322 with the `shopparr_data` volume at `/data`. |
| `.env.example` | Template for `.env`: host `PORT` and `LOG_LEVEL` for Docker Compose. |
| `.dockerignore` | Keeps docs, tests, `node_modules`, builds, databases and `.env` files out of the build context. |
| `.gitignore` | Ignores `node_modules`, builds, `data/`, SQLite files and `.env`. |
| `LICENSE` | Apache License 2.0. |
| `shared/` | Wire types and small pure helpers used by both sides. |
| `server/` | Express API over SQLite. Also serves the built client. |
| `client/` | React single-page app built with Vite. |

## Architecture Overview

- `shared/`: dependency-free TypeScript. `shared/types.ts` holds every request and response type, the store color list, the limits, and the name helpers.
- `server/`: Node 22 and Express 4. It serves `/api/*` and, in production, the files in `client/dist`. Storage is Node's built-in `node:sqlite` (`DatabaseSync`), one file at `${DATA_DIR}/shopparr.db`.
- `client/`: React 19, TypeScript and Vite, styled with plain CSS (`client/src/index.css`). Three pages: List (`/`), Items (`/items`) and Stores (`/stores`).
- `Dockerfile` and `docker-compose.yml`: build both packages and run `server/dist/server/src/index.js` as the `node` user, with SQLite under `/data`.

How one change travels: a page calls `mutate` with one function from `client/src/api.ts`. The server route validates the body, calls one database method that runs in a transaction, and answers with `state`, a full copy of each collection that may have changed. The client replaces those collections and every page re-renders from the server's answer.

## Key Commands

Run these from the repo root.

- Install dependencies for both packages: `npm run install:all`
- Typecheck and test the server, then lint, typecheck and test the client: `npm test`
- Start the API server on port 4322 in watch mode: `npm run dev:server`
- Start the Vite dev server on port 5173, which proxies `/api` to the API server: `npm run dev:client`
- Build the client bundle and compile the server: `npm run build`
- Run the compiled server, which also serves the built client: `npm start`
- Run the production stack in Docker: `docker compose up -d --build`

## Project-Wide Rules

1. Keep the stack self-contained for single-host Docker. Do not add an external database, queue, cloud service, or any request from the browser to another host.
2. Wire types live in `shared/types.ts`. Import from `shared/` with the `.js` extension, and use `import type` for types, so the server (`NodeNext`) and the client (`bundler`) both typecheck.
3. Prices are whole cents on the wire and in the database. Dollars exist only in text a user types and in formatted output (`client/src/lib/money.ts`).
4. Show a store's color only through a `.tone-<color>` class and the `StoreChip` component. Never write a hex color for a store.
5. Style the UI in plain CSS with the tokens in `client/src/index.css`. Do not add Tailwind, a UI kit or any CSS framework.
6. Every change to data goes through `mutate` (`client/src/state.tsx`). The server answers each mutation with the collections that changed, and the client replaces exactly those. If you change which collections a route returns, change the route, its test and the client together.
7. Product rules live in `server/src/db.ts`, and each one has a test in `server/tests/`. "How It Works" in `README.md` states the same rules for users. Change all three together.
8. Keep every tracked folder documented with an `AGENTS.md` in plain English: what the folder is for, a file table that matches the folder, then local rules.
9. Do not use em-dashes in docs or in UI copy.
10. Commit both `package-lock.json` files, because the Dockerfile runs `npm ci`. The `.npmrc` files keep registry URLs out of them. Do not remove that setting.
