# Luna AI

An Electron-based multimodal AI assistant that combines Google's ADK (Agent Development Kit) with real-time audio/video streaming capabilities.

## Setup

### Prerequisites

- Node.js 20.x or higher
- Python 3.11+ (used for the bundled local server and MCP servers)
- Git

### Installation

1. **Clone the repository:**

    ```bash
    git clone https://github.com/enxilium/luna-ai.git
    cd luna-ai
    ```

2. **Install dependencies:**

    ```bash
    npm install
    ```

3. **Setup patched supergateway:**

    ```bash
    npm run setup
    ```

    This will automatically clone the patched supergateway with auto_init fixes, build it locally, and build the MCP servers (Google Workspace MCP server and auth script).

4. **Start the application:**

    ```bash
    npm start
    ```

    This command builds the Electron renderer and automatically launches the bundled Python server from `src/server`. The server runs on a random free localhost port and shuts down when the Electron app closes—no cloud deployment, login flow, or database required.

## Local Python Server (optional)

The Python server can also be run independently for debugging:

```bash
cd src/server
uv sync        # or python -m pip install -e .
uv run python server/__main__.py
```

Environment variables:

- `BROWSERBASE_API_KEY` (required for browser automation tools)
- `BROWSERBASE_PROJECT_ID` (optional, narrows Browserbase sessions)
- `WEATHERAPI_KEY` (optional; enables `/weather` endpoint)
- `LUNA_LOCAL_USERNAME` / `LUNA_LOCAL_TIER` (optional labels shown in logs)

When launched via Electron these values are read from the desktop environment, so add them to your shell profile or `.env` before running `npm start` if needed.

### Manual Supergateway Setup (Alternative)

If you prefer to set up supergateway manually:

```bash
# Clone the patched version
git clone https://github.com/Areo-Joe/supergateway.git supergateway-patched
cd supergateway-patched
git checkout auto_init

# Install and build
npm install
npm run build
cd ..
```

# Known Issues

- Agent claims it's still able to see your screen even after you've stopped screensharing. This is a problem on Gemini's end in their architecture; it thinks it can still see your screen because of the conversation history. Rest assured, current frames are not being sent at all, and if you ask the agent what it sees, it will describe the screen prior to shutting down the stream.

# MCP Build Commands

_Note: These commands are automatically executed by `npm run setup-supergateway`. You can also run them manually using the npm scripts below if you need to rebuild the MCP servers individually._

## Google Workspace

### Build both server and auth script:

```bash
npm run build:mcp-google
```

## Packaging & Installer (Electron Forge)

Electron Forge is already configured (see `forge.config.js`) to bundle the renderer, preload scripts, and a prebuilt Python server so that the desktop app runs standalone.

### Requirements

- [uv](https://github.com/astral-sh/uv) installed and available on your `PATH` (used to lock and run the Python build)
- `.env` populated with the API keys you want to ship (it is copied next to the executable)

### Build steps

1. **Build assets** – generate the Windows ICO from `assets/images/luna-tray.png` and the Python server binary:

    ```bash
    npm run prep:dist   # runs build:icons + build:server
    ```

    The resulting binary is placed in `resources/server/bin/luna-server(.exe)` and will be embedded by Forge.

2. **Generate the installer** – Forge automatically runs `npm run prep:dist` before `package`/`make`, but you can run it explicitly if you want a fresh binary/icon:

    ```bash
    npm run make          # Produces platform-specific installers under out/
    # or use npm run package for unpackaged bundles
    ```

3. **Install/Distribute** – grab the installer inside `out/` (e.g., `luna-ai-win32-x64-<version>-Setup.exe`) and ship it. On launch, `LocalServerService` starts the bundled `luna-server` binary automatically—no system Python required.

### Environment variables inside the installer

- `.env` is copied to the packaged resources directory and loaded at runtime (both in the Electron main/renderer processes and inside the packaged Python server).
- Renderer code has access to the same values via Webpack's `EnvironmentPlugin`, so `process.env.MY_KEY` works as expected.
- Override the timezone the agent should use by editing `LUNA_TIME_ZONE` in `.env` (defaults to `America/New_York`).

### Build server only:

```bash
npm run build:mcp-google-server
```

### Build auth script only:

```bash
npm run build:mcp-google-auth
```

### Manual commands (if needed):

```
# Server
cd assets/servers/google && pyinstaller \
  --onefile \
  --name mcp_server \
  --hidden-import=google \
  --hidden-import=google.oauth2.credentials \
  --hidden-import=google.auth \
  --hidden-import=google.auth.transport.requests \
  --hidden-import=googleapiclient.discovery \
  --hidden-import=googleapiclient.errors \
  --hidden-import=googleapiclient.http \
  --hidden-import=google_auth_oauthlib.flow \
  --hidden-import=pydantic \
  --hidden-import=mcp.servers.fastmcp \
  mcp_server.py

  # Auth script
  cd assets/servers/google && pyinstaller \
  --onefile \
  --name get_credentials \
  --hidden-import=google \
  --hidden-import=google.oauth2.credentials \
  --hidden-import=google.auth \
  --hidden-import=google.auth.transport.requests \
  --hidden-import=google_auth_oauthlib.flow \
  get_credentials.py
```
