const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const { app } = require("electron");
const { logger } = require("../utils");

const isPackaged = app.isPackaged;

class StreamingServerService {
    constructor() {
        this.serverProcess = null;
        this.isRunning = false;
        this.serverPort = 8765;
        this.serverHost = "localhost";

        if (!isPackaged) {
            this.pythonExecutablePath = this.getPythonExecutablePath();
        } else {
            this.serverPath = this.getServerExecutablePath();
        }
    }

    /**
     * Get the correct path to the streaming server script or executable
     * Uses agent module in development, executable in production
     */
    getServerExecutablePath() {
        const resourcesPath =
            process.resourcesPath || path.join(process.cwd(), "resources");

        const executablePath = path.join(
            resourcesPath,
            "app.asar.unpacked",
            "__main__.exe"
        );

        if (fs.existsSync(executablePath)) {
            logger.info(
                "StreamingServer",
                `Found executable at: ${executablePath}`
            );
            return executablePath;
        }

        throw new Error(
            `No streaming server executable found. Checked: ${executablePath}`
        );
    }

    /**
     * Get the correct Python executable path or use direct executable
     * Returns null for executable, Python path for module execution
     */
    getPythonExecutablePath() {
        const venvPythonPath =
            process.platform != "darwin"
                ? path.join(process.cwd(), ".venv", "Scripts", "python.exe")
                : path.join(process.cwd(), ".venv", "bin", "python");

        // Check if venv Python exists, fall back to system Python if not
        if (fs.existsSync(venvPythonPath)) {
            return venvPythonPath;
        } else {
            logger.warn(
                "StreamingServer",
                "Virtual environment Python not found, falling back to system Python"
            );
            return "python";
        }
    }

    /**
     * Start the Python streaming server
     */
    async startServer() {
        if (this.isRunning) {
            logger.warn("StreamingServer", "Server is already running");
            return true;
        }

        if (!isPackaged) {
            const pythonExecutable = this.pythonExecutablePath;

            // In development: use the source directory
            const servicesDir = __dirname; // This is src/main/services
            console.log("Services directory:", servicesDir);
            this.serverProcess = spawn(pythonExecutable, ["-m", "agent"], {
                cwd: servicesDir, // Run from services directory so Python can find the agent package
                stdio: ["pipe", "pipe", "pipe"],
                env: {
                    ...process.env,
                    PYTHONPATH: servicesDir, // Ensure services is in Python path
                    LUNA_HOST: this.serverHost,
                    LUNA_PORT: this.serverPort.toString(),
                },
            });
        } else {
            // Production: check if we have executable first, otherwise use webpack bundled Python files
            const serverPath = this.serverPath;

            if (fs.existsSync(serverPath)) {
                // Use the standalone executable
                logger.info("StreamingServer", `Running executable: ${serverPath}`);
                this.serverProcess = spawn(serverPath, [], {
                    cwd: process.cwd(),
                    stdio: ["pipe", "pipe", "pipe"],
                    env: {
                        ...process.env,
                        LUNA_HOST: this.serverHost,
                        LUNA_PORT: this.serverPort.toString(),
                    },
                });
            } else {
                // Fall back to running webpack bundled Python files as module
                logger.info("StreamingServer", "Executable not found, using bundled Python files");
                
                // Use the webpack output directory
                const webpackMainDir = path.dirname(__dirname); // Should be .webpack/main
                console.log("Webpack main directory:", webpackMainDir);
                
                this.serverProcess = spawn("python", ["-m", "agent"], {
                    cwd: webpackMainDir, // Run from webpack main directory
                    stdio: ["pipe", "pipe", "pipe"],
                    env: {
                        ...process.env,
                        PYTHONPATH: webpackMainDir,
                        LUNA_HOST: this.serverHost,
                        LUNA_PORT: this.serverPort.toString(),
                    },
                });
            }
        }

        this.setupEventHandlers();

        await this.waitForServerReady();

        this.isRunning = true;

        logger.success(
            "StreamingServer",
            `Server started successfully on ${this.serverHost}:${this.serverPort}`
        );

        return true;
    }

    /**
     * Stop the Python streaming server
     */
    stopServer() {
        if (!this.isRunning || !this.serverProcess) {
            logger.warn("StreamingServer", "Server is not running");
            return;
        }

        try {
            // Gracefully terminate the process
            this.serverProcess.kill("SIGTERM");

            // If it doesn't stop gracefully, force kill after timeout
            setTimeout(() => {
                if (this.serverProcess && !this.serverProcess.killed) {
                    logger.warn(
                        "StreamingServer",
                        "Force killing server process"
                    );
                    this.serverProcess.kill("SIGKILL");
                }
            }, 5000);
        } catch (error) {
            console.error("[StreamingServer] Error stopping server:", error);
        }
    }

    /**
     * Set up event handlers for the server process
     * Now only receives our explicit log_info/log_error calls since library output is redirected to devnull
     */
    setupEventHandlers() {
        if (!this.serverProcess) return;

        // Handle stdout (our explicit log_info calls)
        if (this.serverProcess.stdout) {
            this.serverProcess.stdout.on("data", (data) => {
                const output = data.toString().trim();
                if (output) {
                    // All stdout is now intentional info messages from log_info()
                    logger.info("StreamingServer", `[PYTHON] ${output}`);
                }
            });
        }

        // Handle stderr (our explicit log_error calls)
        if (this.serverProcess.stderr) {
            this.serverProcess.stderr.on("data", (data) => {
                const output = data.toString().trim();
                if (output) {
                    // All stderr is now intentional error messages from log_error()
                    logger.error("StreamingServer", `[PYTHON ERROR] ${output}`);
                }
            });
        }

        this.serverProcess.on("close", (code) => {
            logger.info("StreamingServer", `Process exited with code ${code}`);
            this.cleanup();
        });

        this.serverProcess.on("error", (error) => {
            logger.error("StreamingServer", error);
            this.cleanup();
        });
    }

    /**
     * Wait for the server to be ready to accept connections
     */
    async waitForServerReady() {
        return new Promise((resolve) => {
            const checkServer = async () => {
                try {
                    // Try to make a health check request
                    const response = await fetch(
                        `http://${this.serverHost}:${this.serverPort}/health`
                    );
                    if (response.ok) {
                        resolve();
                        return;
                    }
                } catch {
                    // Server not ready yet, continue waiting
                }

                // Check again after a short delay
                setTimeout(checkServer, 1000);
            };

            checkServer();
        });
    }

    /**
     * Cleanup resources
     */
    cleanup() {
        this.isRunning = false;
        this.serverProcess = null;
    }

    /**
     * Check if the server is running
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            port: this.serverPort,
            host: this.serverHost,
            serverUrl: `ws://${this.serverHost}:${this.serverPort}`,
        };
    }

    /**
     * Get the server URL for WebSocket connections
     */
    getWebSocketURL() {
        return `ws://${this.serverHost}:${this.serverPort}`;
    }
}

// Global streaming server instance
let streamingServerService = null;

/**
 * @description Gets or creates the streaming server service instance.
 * @returns {StreamingServerService} The streaming server service instance.
 */
function getStreamingServerService() {
    if (!streamingServerService) {
        streamingServerService = new StreamingServerService();
    }
    return streamingServerService;
}

module.exports = { getStreamingServerService };
