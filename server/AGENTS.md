# Server Package Guide (`server/AGENTS.md`)

This package is the Shopparr backend: an Express 4 HTTP API over a SQLite file, which also serves the built client.

| File | Responsibility |
| :--- | :--- |
| `package.json` | Scripts and dependencies. `express` is the only runtime dependency. |
| `package-lock.json` | Locked versions. The Dockerfile runs `npm ci`, so commit it with every dependency change. |
| `.npmrc` | Sets `omit-lockfile-registry-resolved=true`, so npm writes the lockfile without registry URLs. |
| `tsconfig.json` | Build config. Compiles `src/` and `../shared/` into `dist/`. |
| `tsconfig.test.json` | Typecheck-only config that adds `tests/`. |
| `src/` | The server code. See `src/AGENTS.md`. |
| `tests/` | `node:test` suites. See `tests/AGENTS.md`. |

## Scripts

Run these from `server/`, or from the repo root with `npm --prefix server`.

- `npm run dev`: runs `src/index.ts` in watch mode with `tsx`.
- `npm run build`: compiles to `dist/`. The entry point lands at `dist/server/src/index.js`.
- `npm run typecheck`: typechecks `src/`, `tests/` and `../shared/` without emitting files.
- `npm run start`: runs the compiled server.
- `npm test`: runs every `tests/*.test.ts` suite.

## Environment

| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `PORT` | `4322` | Port the server listens on. |
| `DATA_DIR` | `./data` | Folder that holds `shopparr.db`. Created if missing. |
| `LOG_LEVEL` | `info` | One of `debug`, `info`, `warn`, `error`, `silent`. |

## Rules

1. The contract with the client is `../shared/types.ts` plus the route table in `src/AGENTS.md`. Do not change a response shape here without changing the client in the same commit.
2. Needs Node 22.5 or newer for the built-in `node:sqlite`. Keep `--no-warnings=ExperimentalWarning` in the scripts so logs stay clean.
3. Do not add runtime dependencies. The Docker image only ships what `npm prune --omit=dev` leaves behind. When a dependency does change, run `npm install` here so `.npmrc` applies and the lockfile stays free of registry URLs.
4. The output path `dist/server/src/index.js` is fixed by `rootDir: ".."` in `tsconfig.json`. The root `Dockerfile` and the `start` script both depend on it.
5. Import from `../shared/` with the `.js` extension, and use `import type` for types.
6. Before you finish a change, run `npm run typecheck`, `npm test` and `npm run build`.
7. Never start a long-lived server on port 4322 from a script or a test. Tests listen on port 0.
