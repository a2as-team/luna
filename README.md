# Luna AI

An Electron-based multimodal AI assistant that combines Google's ADK (Agent Development Kit) with real-time audio/video streaming capabilities.

## Setup

### Prerequisites

- Node.js 20.x or higher
- Python 3.8+ (for MCP servers)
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
    npm run setup-supergateway
    ```

    This will automatically clone the patched supergateway with auto_init fixes, build it locally, and build the MCP servers (Google Workspace MCP server and auth script).

4. **Start the application:**
    ```bash
    npm start
    ```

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
