## Self-hosting with Docker

`docker-compose.yml` runs three containers:

| Service  | Role                                                        | Network             |
| -------- | ----------------------------------------------------------- | ------------------- |
| `ui`     | nginx serving the React build, proxying `/api/` to `server` | `edge` + `internal` |
| `server` | Express API                                                 | `internal` only     |
| `db`     | Postgres 16 (data in the `pgdata` volume)                   | `internal` only     |

Only `ui` is attached to the external `edge` network, so a reverse proxy or tunnel
(e.g. `cloudflared`) on that network can reach it at `http://ui:80`. Nothing is published on host ports.

```
cp .env.example .env     # set DB_PASSWORD and EDGE_NETWORK (the existing network cloudflared uses)
docker compose up -d --build
```

The app creates its tables when a game is started, so no manual seeding is needed.
The frontend is built with `REACT_APP_API_BASE_URL=/api` (a build arg), so the Render
deployment, which uses `.env.production`, is unaffected. `DB_SSL=false` turns off the TLS
requirement in `server/db/connection.js` for the local Postgres container.

```

```
