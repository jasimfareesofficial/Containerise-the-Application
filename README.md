# HarborStack — Containerised Application with Docker & PostgreSQL

A full-stack Express + React application packaged with a multi-stage `Dockerfile` (`node:22-alpine`), `.dockerignore`, and `docker-compose.yml` running the web service alongside a persistent `postgres:16-alpine` database.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (includes Docker Engine and Docker Compose v2)
- Git

## One-Command Quick Start

1. **Create your local environment file** (optional — defaults are provided in `docker-compose.yml`):

   ```bash
   cp .env.example .env
   ```

2. **Build and start both containers** with one command:

   ```bash
   docker compose up --build
   ```

3. **Open the running application**:

   - Web interface: [http://localhost:3000](http://localhost:3000)
   - Health & database check: [http://localhost:3000/api/health](http://localhost:3000/api/health)
   - Notes API: [http://localhost:3000/api/records](http://localhost:3000/api/records)

4. **Stop containers** (and keep database volume):

   ```bash
   docker compose down
   ```

   To also wipe the database volume:

   ```bash
   docker compose down -v
   ```

## Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP port exposed by the app container |
| `NODE_ENV` | `production` | Express runtime mode |
| `POSTGRES_USER` | `harbor` | PostgreSQL database username |
| `POSTGRES_PASSWORD` | `harbor_dev_password` | PostgreSQL database password |
| `POSTGRES_DB` | `harborstack` | PostgreSQL database name |
| `DB_PORT` | `5432` | Host port mapped to PostgreSQL |
| `DATABASE_URL` | `postgresql://harbor:harbor_dev_password@db:5432/harborstack` | Connection string injected into the `app` container |

## Verifying Container Health & Persistence

Run these commands in a second terminal while the stack is running:

```bash
# Confirm both services are Up and Healthy
docker compose ps

# Inspect logs from both the app and database
docker compose logs -f

# Verify database persistence across container restarts
docker compose restart app
```

## Proof Screenshots Checklist

1. **Terminal build & startup**: `docker compose up --build` showing `app` and `db` started cleanly.
2. **Container status**: `docker compose ps` showing `harborstack-db (healthy)` and `harborstack-app (healthy)`.
3. **Browser verification**: App UI at `http://localhost:3000` showing PostgreSQL connected, a created record, and `/api/health` returning `"database": "postgres"`.
