const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { app } = require("electron");
const { logger } = require("../utils");
const { getSettingsService } = require("./user/settings-service");
const portfinder = require("portfinder");

const isPackaged = app.isPackaged;

class StreamingServerService {
    constructor() {
        this.serverProcess = null;
        this.isRunning = false;
        this.serverPort = 8765;
        this.serverHost = "localhost";

        // MCP service management
        this.mcpServices = new Map();
        this.mcpConfig = null;
        this.loadMCPConfig();

        if (!isPackaged) {
            this.pythonExecutablePath = this.getPythonExecutablePath();
        } else {
            this.serverPath = this.getServerExecutablePath();
        }
    }

    /**
     * Get the working directory for MCP services
     * First tries to get from user settings, falls back to home directory
     */
    getWorkingDirectory() {
        try {
            const settingsService = getSettingsService();
            const userWorkingDir = settingsService.getConfig(
                "mcpWorkingDirectory"
            );

            if (userWorkingDir && typeof userWorkingDir === "string") {
                logger.info(
                    "StreamingServer",
                    `Using user-configured working directory: ${userWorkingDir}`
                );
                return userWorkingDir;
            }
        } catch {
            // Setting doesn't exist, fall back to home directory
            logger.info(
                "StreamingServer",
                "No MCP working directory configured, using home directory"
            );
        }

        const homeDir = os.homedir();
        logger.info(
            "StreamingServer",
            `Using home directory as working directory: ${homeDir}`
        );
        return homeDir;
    }

    /**
     * Load MCP configuration from assets/servers/mcp.json
     */
    loadMCPConfig() {
        const configPath = path.join(
            process.cwd(),
            "assets",
            "servers",
            "mcp.json"
        );

        if (fs.existsSync(configPath)) {
            const configData = fs.readFileSync(configPath, "utf8");
            this.mcpConfig = JSON.parse(configData);
            logger.info(
                "StreamingServer",
                "MCP configuration loaded successfully"
            );
        } else {
            logger.warn("StreamingServer", "MCP configuration file not found");
            this.mcpConfig = {
                mcpServers: {},
                portRange: { start: 8801, end: 8850 },
            };
        }
    }

    /**
     * Start all configured MCP services
     */
    async startMCPServices() {
        if (!this.mcpConfig?.mcpServers) {
            logger.info("StreamingServer", "No MCP services configured");
            return;
        }

        const services = Object.entries(this.mcpConfig.mcpServers);
        logger.info(
            "StreamingServer",
            `Starting ${services.length} MCP service(s)...`
        );

        for (const [serviceKey, config] of services) {
            await this.startMCPService(serviceKey, config);
            logger.success(
                "StreamingServer",
                `MCP service '${serviceKey}' started successfully`
            );
        }
    }

    /**
     * Start a single MCP service
     */
    async startMCPService(serviceKey, config) {
        if (this.mcpServices.has(serviceKey)) {
            logger.warn(
                "StreamingServer",
                `MCP service '${serviceKey}' is already running`
            );
            return this.mcpServices.get(serviceKey);
        }

        const port = await portfinder.getPortPromise({
            port: 49152,
            stopPort: 65535,
        });

        const args = [...config.args];
        for (let i = 0; i < args.length; i++) {
            args[i] = args[i].replace("{PORT}", port);
        }

        const workingDir = this.getWorkingDirectory();

        logger.info(
            "StreamingServer",
            `Starting MCP service '${serviceKey}' on port ${port}: ${config.command} ${args.join(" ")} in ${workingDir}`
        );

        const mcpProcess = spawn(config.command, args, {
            cwd: workingDir,
            stdio: ["pipe", "pipe", "pipe"],
            shell: true,
            env: {
                ...process.env,
                NODE_ENV: "production",
            },
        });

        const serviceInfo = {
            process: mcpProcess,
            config: config,
            port: port,
            url: `http://localhost:${port}`,
            ready: true,
            startTime: Date.now(),
        };

        this.setupMCPEventHandlers(serviceKey, serviceInfo);

        this.mcpServices.set(serviceKey, serviceInfo);

        return serviceInfo;
    }

    /**
     * Set up event handlers for MCP service process
     */
    setupMCPEventHandlers(serviceKey, serviceInfo) {
        const { process: mcpProcess } = serviceInfo;

        mcpProcess.on("error", (error) => {
            logger.error("MCP", `Service '${serviceKey}' error: ${error}`);
            this.mcpServices.delete(serviceKey);
        });
    }

    /**
     * Stop all MCP services
     */
    async stopMCPServices() {
        if (this.mcpServices.size === 0) {
            return;
        }

        logger.info(
            "StreamingServer",
            `Stopping ${this.mcpServices.size} MCP service(s)...`
        );

        const stopPromises = Array.from(this.mcpServices.entries()).map(
            async ([serviceKey]) => {
                await this.stopMCPService(serviceKey);
            }
        );

        await Promise.all(stopPromises);
        this.mcpServices.clear();
    }

    /**
     * Stop a single MCP service
     */
    async stopMCPService(serviceKey) {
        const serviceInfo = this.mcpServices.get(serviceKey);
        if (!serviceInfo) {
            return;
        }

        const { process: mcpProcess } = serviceInfo;

        if (mcpProcess && !mcpProcess.killed) {
            mcpProcess.kill("SIGTERM");

            // Force kill if doesn't stop gracefully
            setTimeout(() => {
                if (!mcpProcess.killed) {
                    logger.warn("MCP", `Force killing service '${serviceKey}'`);
                    mcpProcess.kill("SIGKILL");
                }
            }, 5000);
        }

        this.mcpServices.delete(serviceKey);
        logger.info("MCP", `Service '${serviceKey}' stopped`);
    }

    /**
     * Get MCP service information
     */
    getMCPServices() {
        const services = {};
        for (const [key, info] of this.mcpServices) {
            services[key] = {
                name: info.config.name,
                url: info.url,
                port: info.port,
                ready: info.ready,
                uptime: Date.now() - info.startTime,
            };
        }
        return services;
    }

    getMCPPortMapping() {
        const mapping = {};
        for (const [key, info] of this.mcpServices) {
            mapping[key] = info.port;
        }
        return mapping;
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
                "Virtual environment Python not found, using system Python"
            );
            return "python";
        }
    }

    /**
     * Start the Python streaming server
     */
    async startServer() {
        if (this.isRunning) {
            return true;
        }

        // Start MCP services first
        await this.startMCPServices();

        // Get MCP port mapping to pass to Python server
        const mcpPortMapping = this.getMCPPortMapping();
        const mcpPortsJson = JSON.stringify(mcpPortMapping);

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
                    LUNA_MCP_PORTS: mcpPortsJson,
                },
            });
        } else {
            // Production: check if we have executable first, otherwise use webpack bundled Python files
            const serverPath = this.serverPath;

            if (fs.existsSync(serverPath)) {
                // Use the standalone executable
                logger.info(
                    "StreamingServer",
                    `Running executable: ${serverPath}`
                );
                this.serverProcess = spawn(serverPath, [], {
                    cwd: process.cwd(),
                    stdio: ["pipe", "pipe", "pipe"],
                    env: {
                        ...process.env,
                        LUNA_HOST: this.serverHost,
                        LUNA_PORT: this.serverPort.toString(),
                        LUNA_MCP_PORTS: mcpPortsJson,
                    },
                });
            } else {
                throw new Error("No streaming server executable found.");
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
    async stopServer() {
        if (!this.isRunning || !this.serverProcess) {
            logger.warn("StreamingServer", "Server is not running");
            return;
        }

        // Stop MCP services first
        await this.stopMCPServices();

        // Gracefully terminate the process
        this.serverProcess.kill("SIGTERM");

        // If it doesn't stop gracefully, force kill after timeout
        setTimeout(() => {
            if (this.serverProcess && !this.serverProcess.killed) {
                logger.warn("StreamingServer", "Force killing server process");
                this.serverProcess.kill("SIGKILL");
            }
        }, 5000);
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

        this.serverProcess.on("close", async (code) => {
            logger.info("StreamingServer", `Process exited with code ${code}`);
            await this.cleanup();
        });

        this.serverProcess.on("error", async (error) => {
            logger.error("StreamingServer", error);
            await this.cleanup();
        });
    }

    /**
     * Wait for the server to be ready to accept connections
     */
    async waitForServerReady() {
        return new Promise((resolve) => {
            const checkServer = async () => {
                // Network connection - non-deterministic, handle failures
                try {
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
    async cleanup() {
        this.isRunning = false;
        this.serverProcess = null;
        await this.stopMCPServices();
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
            mcpServices: this.getMCPServices(),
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
