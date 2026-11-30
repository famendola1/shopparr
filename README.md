# Shopparr

Shopparr is a self-hosted shopping list that groups what you need by the store you will buy it at. It remembers every item you add, the stores that sell it, and its price at each store. It runs as one Docker container and keeps its data in a local SQLite file.

## Pages

| Path | Page | Purpose |
| :--- | :--- | :--- |
| `/` | List | The shopping list. Add bar on top, then entries grouped by store. |
| `/items` | Items | Every remembered item, A to Z, with its stores, prices and default store. |
| `/stores` | Stores | All stores with their colors. Add, rename, recolor and delete. |

## Quick Start with Docker

1. Build and start the container:

```bash
docker compose up -d --build
```

The build downloads npm packages inside the build containers, so Docker needs to reach an npm registry while it builds.

2. Open `http://localhost:4322`.

Good to know:

- **Data.** The database is one file, `/data/shopparr.db`, on the `shopparr_data` Docker volume (Docker Compose lists it as `shopparr_shopparr_data`). It survives restarts, rebuilds, `docker compose down` and a crash: every change is written to disk before the app confirms it. Only removing the volume deletes it (`docker compose down -v` or `docker volume rm`).
- **Port.** To use another host port, copy `.env.example` to `.env` and set `PORT`. Inside the container the app always listens on 4322.
- **Logs.** Run `docker compose logs -f`. Set `LOG_LEVEL=debug` in `.env` to also log health checks.
- **Access.** There are no accounts and no login. Anyone who can reach the port can read and change the list, so keep it on a network you trust.

To back up the database, stop the container, copy the file out, and start it again:

```bash
docker compose stop
docker cp shopparr:/data/shopparr.db ./shopparr-backup.db
docker compose start
```

Stop first. The database uses SQLite's write-ahead log, and a clean stop folds the latest changes into the one file.

## How It Works

Shopparr keeps three things: **stores**, **items** (everything you have added, remembered with its stores and prices) and the **list** (the entries you want to buy now).

- **Anywhere** is the built-in group for list entries with no store. It is not a store. You cannot rename or delete it, and no store can take its name.
- **Adding to the list.** Type a name in the add bar. A name Shopparr has not seen becomes a new item. If you pick a store, the entry goes there. If you pick none, it goes to the item's default store, or to Anywhere when the item has no store. The line under the bar shows where the entry will go, and removing the store shown there sends it to Anywhere. Adding the same item twice gives two entries.
- **Default store.** The first store associated with an item becomes its default. You can change it on the Items page. If the default is removed, the store associated the longest ago takes over.
- **Edits on the list stay on the list.** Changing an entry's name, quantity, note/unit, price or check mark changes only that entry. One exception: choosing a store for an entry also remembers that store for the item.
- **Remembered prices.** On the Items page an item can have one price per store, plus an optional package size and unit (such as `64 fl oz`) with an automatic price-per-unit readout (or the item's price per `ea` when no size is set). A new entry starts with the price remembered for its store. The entry holds a copy, so changing a remembered price later leaves entries already on the list alone.
- **The price follows the store, unless you typed one.** Move an entry to another store and it takes the price remembered there. It has no price when none is remembered, or when it moves to Anywhere. When an item has different remembered prices across stores, the quick move sheet shows each store's price and highlights the cheapest one. A price you typed on the entry stays through moves. Clear it, and the next move follows the store again.
- **Deleting a store.** Items lose that store and the price remembered for it. Items that had it as their default get a new default. Its list entries move to Anywhere and keep their prices.
- **Deleting an item.** Its stores and remembered prices go with it. Entries already on the list stay. Renaming an item also leaves entries already on the list as they are.
- **Store colors.** Each store has one of 12 colors, shown wherever the store appears. A new store gets the first color no other store uses, or the least used one, unless you pick another.
- **Totals and checked entries.** Each group shows how many entries are left to buy and an estimated total: price times quantity for unchecked entries that have a price. Checked entries drop to the bottom of their group. "Clear checked" takes them off the list and leaves items, stores and prices as they are.
- **Store filter.** When your list spans more than one group, store pills appear below the add bar so you can show only the store you are in, plus Anywhere.
- **Names.** Store names and item names are unique, ignoring case and extra spaces.
- **Live sync.** Open tabs and phones stay in sync over Server-Sent Events (`GET /api/events`), so check-offs and edits appear right away on other devices.
- **Offline check-offs.** If a phone loses reception in a store, check-off taps are queued locally in the browser and synced automatically when the connection returns.

## Local Development (Without Docker)

Requires Node.js 22.5 or newer, because the server uses the built-in `node:sqlite` module.

```bash
npm run install:all
npm test
```

`npm test` typechecks and tests the server, then lints, typechecks and tests the client.

Start the API server (`http://localhost:4322`) and the Vite dev server (`http://localhost:5173`) in separate terminals, then open the Vite address. Vite proxies `/api` to the API server.

```bash
npm run dev:server
npm run dev:client
```

To run the production build without Docker, build both packages and start the server. It serves the app on `http://localhost:4322` and stores the database in `server/data/shopparr.db`.

```bash
npm run build
npm start
```

## Configuration

| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `PORT` | `4322` | Port the server listens on. |
| `DATA_DIR` | `./data` | Folder that holds `shopparr.db`. Created if missing. |
| `LOG_LEVEL` | `info` | One of `debug`, `info`, `warn`, `error`, `silent`. |

- With Docker Compose, `PORT` in `.env` is the host port and `LOG_LEVEL` is passed to the container. `DATA_DIR` is fixed at `/data`.
- Without Docker, set these in your shell. The server does not read `.env`. `DATA_DIR` is relative to the folder the server starts in, which is `server/` for the root scripts.
- The Vite dev server proxies `/api` to port 4322. If you start the API server on another port, set `API_PORT` to match (in your shell or in `.env`). Vite ignores `PORT`, so changing the Docker host port does not affect local development.

## API

All bodies are JSON. The request and response types live in `shared/types.ts`.

| Method and path | What it does |
| :--- | :--- |
| `GET /api/health` | Health check. Answers `{ "ok": true }`. |
| `GET /api/events` | Server-Sent Events stream that broadcasts state patches as data changes. |
| `GET /api/state` | Returns all stores, items and list entries. |
| `POST /api/list` | Adds a list entry. Finds or creates the item by name. |
| `PATCH /api/list/:id` | Edits one entry: name, quantity, note, price, store or check mark. |
| `DELETE /api/list/:id` | Removes one entry. |
| `POST /api/list/clear-checked` | Removes every checked entry. |
| `POST /api/stores` | Finds or creates a store by name. |
| `PATCH /api/stores/:id` | Renames or recolors a store. |
| `DELETE /api/stores/:id` | Deletes a store. Its entries move to Anywhere. |
| `POST /api/items` | Finds or creates an item by name. |
| `PATCH /api/items/:id` | Renames an item. |
| `DELETE /api/items/:id` | Deletes an item. Its entries stay on the list. |
| `PUT /api/items/:id/stores/:storeId` | Associates a store with an item. Sets its price or makes it the default. |
| `DELETE /api/items/:id/stores/:storeId` | Removes a store from an item. |

Every call that changes data answers with `state`: a full copy of each collection (`stores`, `items`, `entries`) the call may have changed. Prices are whole cents. Errors are `{ "error": "message" }` with status 400 for bad input, 404 for an unknown id and 409 for a rename onto a name that exists.

## Repository Structure

Every folder has an `AGENTS.md` that lists its files and local rules. Start with the one in the repo root.

- `shared/`: TypeScript types and small helpers used by both the server and the client.
- `server/`: Express API, the SQLite database (`node:sqlite`) and the tests for every rule above.
- `client/`: React, TypeScript and plain CSS frontend, built with Vite.
- `Dockerfile`, `docker-compose.yml`: the single-container build and how to run it.

## Lockfiles and npm Registries

Both lockfiles are written without registry URLs. `server/.npmrc` and `client/.npmrc` set `omit-lockfile-registry-resolved=true`, so `package-lock.json` keeps versions and integrity hashes only. `npm ci` then downloads from whichever registry npm is configured for on that machine, both locally and in the Docker build.
