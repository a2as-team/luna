const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { app } = require("electron");
const {
    logger,
    generateMCPCommand,
    getPythonExecutablePath,
    getServerExecutablePath,
} = require("../utils");
const { getSettingsService } = require("./user/settings-service");
const getPortModule = require("get-port");
const getPort = getPortModule.default || getPortModule;
const { portNumbers } = getPortModule;

const isPackaged = app.isPackaged;

class StreamingServerService {
    constructor() {
        this.serverProcess = null;
        this.isRunning = false;

        // Initialize server host and port from environment variables
        this.serverHost = process.env.STREAMING_SERVER_HOST || "localhost";
        this.serverPort = parseInt(process.env.STREAMING_SERVER_PORT) || 8765;

        this.mcpServices = new Map();
        this.mcpConfig = null;
        this.allocatedPorts = new Set();
        this.loadMCPConfig();

        if (!isPackaged) {
            this.pythonExecutablePath = getPythonExecutablePath();
        } else {
            this.serverPath = getServerExecutablePath();
        }
    }

    /**
     * Get the working directory for filesystem MCP.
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
            app.getAppPath(),
            "assets",
            "servers",
            "mcp.json"
        );

        if (fs.existsSync(configPath)) {
            const configData = fs.readFileSync(configPath, "utf8");
            this.mcpConfig = JSON.parse(configData);
        } else {
            logger.warn("StreamingServer", "MCP configuration file not found");
            this.mcpConfig = {
                mcpServers: {},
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
        const port = await getPort({
            port: portNumbers(49152, 65535),
            exclude: Array.from(this.allocatedPorts), // Exclude already allocated ports
        });

        this.allocatedPorts.add(port);

        const command = generateMCPCommand(config, port);

        const workingDir = this.getWorkingDirectory();

        logger.info(
            "StreamingServer",
            `Starting MCP service '${serviceKey}' on port ${port}: ${command} in ${workingDir}`
        );

        const mcpProcess = spawn(command, {
            cwd: workingDir,
            stdio: ["pipe", "pipe", "pipe"],
            shell: true,
            env: {
                ...process.env,
                ...(config.env || {}), // Include environment variables from config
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
        this.allocatedPorts.clear(); // Clear all allocated ports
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

            setTimeout(() => {
                if (!mcpProcess.killed) {
                    logger.warn("MCP", `Force killing service '${serviceKey}'`);
                    mcpProcess.kill("SIGKILL");
                }
            }, 5000);
        }

        this.mcpServices.delete(serviceKey);

        // Remove port from allocated ports
        if (serviceInfo.port) {
            this.allocatedPorts.delete(serviceInfo.port);
        }

        logger.info("MCP", `Service '${serviceKey}' stopped`);
    }

    /**
     * Returns a mapping of MCP names to their ports.
     */
    getMCPPortMapping() {
        const mapping = {};
        for (const [key, info] of this.mcpServices) {
            mapping[key] = info.port;
        }
        return mapping;
    }

    /**
     * Start the Python streaming server
     */
    async startServer() {
        if (this.isRunning) {
            return true;
        }

        await this.startMCPServices();

        const mcpPortMapping = this.getMCPPortMapping();
        const mcpPortsJson = JSON.stringify(mcpPortMapping);

        const GOOGLE_CLIENT_SECRETS_FILE = path.join(
            app.getAppPath(),
            "/assets/servers/google/client_secrets.json"
        );

        const GOOGLE_TOKEN_FILE = path.join(
            app.getPath("userData"),
            "assets/services/google/tokens.json"
        );

        const serverOptions = {
            cwd: path.join(app.getAppPath(), "src/main/services"),
            stdio: ["pipe", "pipe", "pipe"],
            env: {
                ...process.env,
                MCP_PORTS: mcpPortsJson,
                GOOGLE_CLIENT_SECRETS_FILE: GOOGLE_CLIENT_SECRETS_FILE,
                GOOGLE_TOKEN_FILE: GOOGLE_TOKEN_FILE,
            },
        };

        if (!isPackaged) {
            // In development: use the source directory
            const pythonExecutable = this.pythonExecutablePath;

            this.serverProcess = spawn(
                pythonExecutable,
                ["-m", "agent"],
                serverOptions
            );
        } else {
            // Production: use executable
            const serverPath = this.serverPath;

            this.serverProcess = spawn(serverPath, [], serverOptions);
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

        await this.stopMCPServices();

        this.serverProcess.kill("SIGTERM");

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

        if (this.serverProcess.stdout) {
            this.serverProcess.stdout.on("data", (data) => {
                const output = data.toString().trim();
                if (output) {
                    logger.info("StreamingServer", `${output}`);
                }
            });
        }

        if (this.serverProcess.stderr) {
            this.serverProcess.stderr.on("data", (data) => {
                const output = data.toString().trim();
                if (output) {
                    logger.error("StreamingServer", `${output}`);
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
        this.allocatedPorts.clear(); // Clear allocated ports on cleanup
    }

    /**
     * Get the server URL for WebSocket connections
     */
    getWebSocketURL() {
        return `ws://${this.serverHost}:${this.serverPort}/ws`;
    }
}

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
