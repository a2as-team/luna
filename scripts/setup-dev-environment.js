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
