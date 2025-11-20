docker build -t luna-ai-server .
docker run -p 8000:8000 \
# Luna AI Local Server

This directory contains the Python services that now ship **inside** the Luna Electron app. The server spins up next to the desktop client, answers health checks from the main process, and powers all real-time audio/video + automation features without requiring any cloud deployment, authentication service, or external database.

## Highlights

- **Self-contained** – launched automatically by Electron via `LocalServerService` and torn down when the desktop app quits.
- **No auth/database** – every connection uses a synthesized local user context; there are no JWTs, login routes, or Postgres dependencies.
- **Fast feedback loop** – restart the Electron app (or just the Python entry point) to develop tools, wake-word logic, or automation flows.
- **Optional APIs** – integrations such as Browserbase and OpenWeather remain configurable through environment variables.

## Prerequisites

- Python 3.11+
- `uv` (recommended) or a modern pip version capable of reading `pyproject.toml`
- Required environment variables for certain tools (see below)

## Running the server manually

The Electron app automatically launches `server/__main__.py`, but you can run it solo for debugging.

```bash
cd src/server
uv sync            # or: python -m pip install -e .
uv run python server/__main__.py
```

By default the server listens on `HOST=127.0.0.1` and `PORT=8080`. When spawned from Electron these values are overridden with a random free port that is published to the renderer via IPC.

## Environment variables

| Variable              | Description                                                       | Default         | Required |
| --------------------- | ----------------------------------------------------------------- | --------------- | -------- |
| `HOST`                | Bind address when running standalone                              | `127.0.0.1`     | No       |
| `PORT`                | TCP port when running standalone                                  | `8080`          | No       |
| `BROWSERBASE_API_KEY` | Enables Browserbase-backed automation tools                       | _none_          | Yes*     |
| `BROWSERBASE_PROJECT_ID` | Optional Browserbase project scoping                          | _none_          | No       |
| `WEATHERAPI_KEY`      | Unlocks the `/weather` endpoint                                   | _none_          | No       |
| `LUNA_LOCAL_USERNAME` | Label used in logs for the synthesized local user context         | `local-user`    | No       |
| `LUNA_LOCAL_TIER`     | Secondary label for the local context                             | `local`         | No       |

\*Only required if you exercise the browser automation tools. Launching the core assistant without Browserbase credentials still works; those tools simply stay disabled.

## How Electron uses it

1. `LocalServerService` allocates an available port (default range `8765-8865`).
2. The service spawns `python server/__main__.py` (or a packaged binary) with `HOST`, `PORT`, and any existing environment variables.
3. The main process polls `GET /health` until the server reports ready, then exposes the base URL to the renderer.
4. When Electron shuts down, the child process receives a kill signal so the Python runtime exits cleanly.

Because the desktop client owns the lifecycle, there is no need for login dialogs, JWT refresh, or remote configuration—everything is local to the user’s machine.

## Endpoints

- `GET /` – informational metadata (version, connected client count)
- `GET /health` – readiness probe used by Electron
- `GET /weather?city=` – optional weather lookup if `WEATHERAPI_KEY` is provided
- `POST /mcp/{client}/{tool}` – MCP bridge for tools such as filesystem/Google
- `WebSocket /ws` – combined text/voice channel (no auth params required)

## Troubleshooting

- **Server never becomes healthy** – run `uv run python server/__main__.py` manually to capture stack traces. Ensure Python 3.11+ and the dependencies from `pyproject.toml` are installed.
- **Browser automation fails immediately** – verify `BROWSERBASE_API_KEY` and (optionally) `BROWSERBASE_PROJECT_ID` are exported in your shell before launching Electron.
- **Weather endpoint returns 500** – add `WEATHERAPI_KEY` or remove the weather widget in the renderer if you don’t plan to use it.

## License

[Your License Here]
