#!/usr/bin/env node

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const SUPERGATEWAY_DIR = path.join(__dirname, "..", "supergateway-patched");
const REPO_URL = "https://github.com/Areo-Joe/supergateway.git";
const BRANCH = "fix/auto_init"; // The branch with the auto_init fix

console.log("🚀 Setting up patched supergateway...\n");

(async () => {
    try {
        // Check if directory already exists
        if (fs.existsSync(SUPERGATEWAY_DIR)) {
            console.log(
                "📁 Supergateway directory already exists. Checking if it needs updating..."
            );

            // Check if it's a git repository and has the right branch
            try {
                const currentBranch = execSync("git branch --show-current", {
                    cwd: SUPERGATEWAY_DIR,
                    encoding: "utf8",
                }).trim();

                if (currentBranch === BRANCH) {
                    console.log(`✅ Already on correct branch: ${BRANCH}`);
                } else {
                    console.log(`🔄 Switching to branch: ${BRANCH}`);
                    execSync(`git checkout ${BRANCH}`, {
                        cwd: SUPERGATEWAY_DIR,
                        stdio: "inherit",
                    });
                }

                // Pull latest changes
                console.log("📥 Pulling latest changes...");
                execSync("git pull", {
                    cwd: SUPERGATEWAY_DIR,
                    stdio: "inherit",
                });
            } catch {
                console.log(
                    "⚠️  Directory exists but is not a git repository. Removing and cloning fresh..."
                );
                fs.rmSync(SUPERGATEWAY_DIR, { recursive: true, force: true });
                cloneAndSetup();
            }
        } else {
            cloneAndSetup();
        }

        // Install dependencies and build
        console.log("\n📦 Installing dependencies...");
        execSync("npm install", {
            cwd: SUPERGATEWAY_DIR,
            stdio: "inherit",
        });

        console.log("\n🔨 Building supergateway...");
        execSync("npm run build", {
            cwd: SUPERGATEWAY_DIR,
            stdio: "inherit",
        });

        // Verify the build
        const distPath = path.join(SUPERGATEWAY_DIR, "dist");
        if (fs.existsSync(distPath)) {
            console.log("✅ Supergateway built successfully!");
        } else {
            throw new Error("Build failed - dist directory not found");
        }

        console.log("\n🎉 Supergateway setup complete!");
        console.log("You can now run: npm start");

        // Build MCP servers
        console.log("\n🔧 Building MCP servers...");
        await buildMCPServers();

        console.log("\n🎊 Complete setup finished!");
        console.log("All components are ready. Run: npm start");
    } catch (error) {
        console.error("❌ Setup failed:", error.message);
        process.exit(1);
    }
})();

function cloneAndSetup() {
    console.log("📥 Cloning supergateway repository...");
    execSync(
        `git clone ${REPO_URL} --branch fix/auto_init --single-branch supergateway-patched`,
        {
            cwd: path.join(__dirname, ".."),
            stdio: "inherit",
        }
    );
}

async function buildMCPServers() {
    const googleServerDir = path.join(
        __dirname,
        "..",
        "assets",
        "servers",
        "google"
    );

    // Create directory if it doesn't exist
    if (!fs.existsSync(googleServerDir)) {
        console.log("📁 Creating Google MCP server directory...");
        fs.mkdirSync(googleServerDir, { recursive: true });
        console.log("✅ Google MCP server directory created");
    }

    // Check if pyinstaller is available
    try {
        execSync("pyinstaller --version", { stdio: "pipe" });
    } catch {
        console.log("⚠️  PyInstaller not found. Skipping MCP builds.");
        console.log("To build MCP servers manually:");
        console.log("  pip install pyinstaller");
        console.log("  cd assets/servers/google");
        console.log("  # Then run the pyinstaller commands from the README");
        return;
    }

    console.log("🏗️  Building Google MCP server...");

    try {
        const venvCommand = `python -m venv .venv`;
        execSync(venvCommand, {
            cwd: googleServerDir,
            stdio: "inherit",
        });

        const activateCommand =
            process.platform === "win32"
                ? `.\\.venv\\Scripts\\activate`
                : `source .venv/bin/activate`;
        execSync(activateCommand, {
            cwd: googleServerDir,
            stdio: "inherit",
        });

        const pipCommand = `pip install -r requirements.txt`;

        execSync(pipCommand, {
            cwd: googleServerDir,
            stdio: "inherit",
        });

        // Build MCP server
        const serverCommand = `pyinstaller --onefile --name mcp_server --hidden-import=google --hidden-import=google.oauth2.credentials --hidden-import=google.auth --hidden-import=google.auth.transport.requests --hidden-import=googleapiclient.discovery --hidden-import=googleapiclient.errors --hidden-import=googleapiclient.http --hidden-import=google_auth_oauthlib.flow --hidden-import=pydantic --hidden-import=mcp.servers.fastmcp mcp_server.py`;

        execSync(serverCommand, {
            cwd: googleServerDir,
            stdio: "inherit",
        });

        console.log("✅ Google MCP server built successfully");

        // Build auth script
        console.log("🔐 Building Google auth script...");
        const authCommand = `pyinstaller --onefile --name get_credentials --hidden-import=google --hidden-import=google.oauth2.credentials --hidden-import=google.auth --hidden-import=google.auth.transport.requests --hidden-import=google_auth_oauthlib.flow get_credentials.py`;

        execSync(authCommand, {
            cwd: googleServerDir,
            stdio: "inherit",
        });

        console.log("✅ Google auth script built successfully");

        // Clean up build artifacts
        console.log("🧹 Cleaning up build artifacts...");
        execSync("del *.spec", {
            cwd: googleServerDir,
            stdio: "inherit",
        });
        execSync("rmdir /s /q build", {
            cwd: googleServerDir,
            stdio: "inherit",
        });
        if (fs.existsSync(path.join(googleServerDir, "dist"))) {
            execSync("rmdir /s /q dist", {
                cwd: googleServerDir,
                stdio: "inherit",
            });
        }
        console.log("✅ Cleanup completed");
    } catch {
        console.log(
            "⚠️  MCP build failed. You may need to install additional Python dependencies."
        );
        console.log(
            "Required packages: pip install google-api-python-client google-auth-oauthlib pydantic mcp"
        );
        console.log(
            "Then run the pyinstaller commands from the README manually."
        );
    }
}
