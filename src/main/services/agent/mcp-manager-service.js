const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { app } = require("electron");
const {
    logger,
    generateMCPCommand,
    getMCPResourcePath,
} = require("../../utils");
const { getSettingsService } = require("../user/settings-service");
const getPortModule = require("get-port");
const getPort = getPortModule.default || getPortModule;
const { portNumbers } = getPortModule;

class MCPManagerService {
    constructor() {
        this.mcpServices = new Map();
        this.allocatedPorts = new Set();
    }

    async initialize() {
        await this.startMCPServices();
        logger.success("MCPManager", "All MCP servers up and running.");
    }

    /**
     * Call the MCP service (HTTP proxy) managed by the MCP manager.
     * Forwards the provided data as a JSON POST and returns parsed JSON response.
     * @param {string} serviceName
     * @param {any} data
     */
    async callMCPService(serviceName, data) {
        const serviceInfo = this.mcpServices.get(serviceName);

        if (!serviceInfo) {
            throw new Error(`MCP service '${serviceName}' not found`);
        }

        if (!serviceInfo.ready) {
            throw new Error(`MCP service '${serviceName}' is not ready yet`);
        }

        const url = serviceInfo.url;

        const res = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream", // required by supergateway
            },
            body: JSON.stringify(data),
        });

        // Some endpoints may return SSE even for single messages
        const contentType = (
            res.headers.get("content-type") || ""
        ).toLowerCase();

        if (contentType.includes("application/json")) {
            return await res.json();
        } else if (contentType.includes("text/event-stream")) {
            // If SSE, parse manually
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let json = null;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                let events;
                while ((events = buffer.split("\n\n")).length > 1) {
                    const eventBlock = events.shift();
                    buffer = events.join("\n\n");

                    if (!eventBlock.trim()) continue;

                    const dataLine = eventBlock
                        .split("\n")
                        .find((l) => l.startsWith("data:"));
                    if (dataLine) {
                        json = JSON.parse(dataLine.slice(5).trim());
                    }
                }
            }

            if (buffer.trim().startsWith("data:")) {
                json = JSON.parse(buffer.trim().slice(5));
            }

            return json;
        } else {
            const text = await res.text();

            if (!text.trim()) {
                return null;
            }

            throw new Error(`Unexpected content type: ${contentType}`);
        }
    }

    /**
     * Get the working directory for MCP services.
     * For filesystem MCP: fetch user settings, if not set, resort to user home dir
     * For all other MCPs: use getAppPath/assets/servers/{serviceKey}
     * @param {string} serviceKey - The MCP service key
     */
    getWorkingDirectory(serviceKey) {
        // Special handling for filesystem MCP
        if (serviceKey === "filesystem") {
            try {
                const settingsService = getSettingsService();
                const userWorkingDir = settingsService.getConfig(
                    "mcpWorkingDirectory"
                );

                if (userWorkingDir && typeof userWorkingDir === "string") {
                    logger.debug(
                        "MCPManager",
                        `Using user-configured working directory: ${userWorkingDir}`
                    );
                    return userWorkingDir;
                }
            } catch {
                logger.debug(
                    "MCPManager",
                    "No MCP working directory configured, using home directory"
                );
            }

            const homeDir = os.homedir();
            logger.debug(
                "MCPManager",
                `Using home directory as working directory: ${homeDir}`
            );
            return homeDir;
        }

        // For all other MCP services, use the service-specific directory
        const serviceDir = getMCPResourcePath(serviceKey);
        logger.debug(
            "MCPManager",
            `Using service directory as working directory: ${serviceDir}`
        );
        return serviceDir;
    }

    /**
     * Check if all MCP services are ready
     * @returns {boolean} - True if all services are ready
     */
    areAllServicesReady() {
        if (this.mcpServices.size === 0) {
            return false;
        }

        for (const serviceInfo of this.mcpServices.values()) {
            if (!serviceInfo.ready) {
                return false;
            }
        }

        return true;
    }

    /**
     * Get the status of all MCP services
     * @returns {Object} - Object with service statuses
     */
    getServiceStatuses() {
        const statuses = {};
        for (const [serviceKey, serviceInfo] of this.mcpServices.entries()) {
            statuses[serviceKey] = {
                ready: serviceInfo.ready,
                uptime: Date.now() - serviceInfo.startTime,
                url: serviceInfo.url,
            };
        }
        return statuses;
    }

    /**
     * Wait for all MCP services to be ready using health checks
     */
    async waitForAllServicesReady() {
        const serviceKeys = Array.from(this.mcpServices.keys());
        const healthCheckPromises = serviceKeys.map((serviceKey) =>
            this.waitForServiceReady(serviceKey)
        );

        await Promise.all(healthCheckPromises);
        logger.success(
            "MCPManager",
            "All MCP services are ready and responding"
        );
    }

    /**
     * Wait for a specific MCP service to be ready using health checks
     * @param {string} serviceKey - The service key to check
     * @param {number} maxAttempts - Maximum number of health check attempts (default: 30)
     * @param {number} intervalMs - Interval between health checks in milliseconds (default: 1000)
     */
    async waitForServiceReady(serviceKey, maxAttempts = 30, intervalMs = 1000) {
        const serviceInfo = this.mcpServices.get(serviceKey);
        if (!serviceInfo) {
            throw new Error(`Service '${serviceKey}' not found`);
        }

        logger.debug(
            "MCPManager",
            `Waiting for service '${serviceKey}' to be ready...`
        );

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                const isReady = await this.checkServiceHealth(serviceKey);
                if (isReady) {
                    // Mark service as ready
                    serviceInfo.ready = true;
                    logger.success(
                        "MCPManager",
                        `Service '${serviceKey}' is ready (attempt ${attempt})`
                    );
                    return true;
                }
            } catch (error) {
                logger.error(
                    "MCPManager",
                    `Health check failed for '${serviceKey}' (attempt ${attempt}): ${error.message}`
                );
            }

            if (attempt < maxAttempts) {
                await new Promise((resolve) => setTimeout(resolve, intervalMs));
            }
        }

        throw new Error(
            `Service '${serviceKey}' failed to become ready after ${maxAttempts} attempts`
        );
    }

    /**
     * Check if an MCP service is healthy and ready to accept requests
     * @param {string} serviceKey - The service key to check
     * @returns {Promise<boolean>} - True if service is ready
     */
    async checkServiceHealth(serviceKey) {
        const serviceInfo = this.mcpServices.get(serviceKey);
        if (!serviceInfo) {
            return false;
        }

        try {
            // Simple HTTP GET request to check if the service is responding
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

            const response = await fetch(serviceInfo.url, {
                method: "GET",
                headers: {
                    Accept: "text/html,application/json,*/*",
                },
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            // Service is ready if it responds (even with an error status like 404 or 405)
            // This just means the HTTP server is up and responding
            return response.status < 600; // Accept all HTTP responses except for 6xx (non-standard)
        } catch (error) {
            // Connection refused, timeout, or other network errors mean service isn't ready
            logger.error(
                "MCPManager",
                `Health check failed for '${serviceKey}': ${error.message}`
            );
            return false;
        }
    }

    /**
     * Start all configured MCP services
     */
    async startMCPServices() {
        const configPath = getMCPResourcePath("mcp.json");

        const mcpConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
        const services = Object.entries(mcpConfig.mcpServers);

        for (const [serviceKey, config] of services) {
            await this.startMCPService(serviceKey, config);
        }

        logger.debug(
            "MCPManager",
            "Waiting for all MCP services to be ready..."
        );

        // Wait for all services to be ready using health checks
        await this.waitForAllServicesReady();

        logger.success("MCPManager", "MCP services initialization complete.");
    }

    /**
     * Start a single MCP service
     */
    async startMCPService(serviceKey, config) {
        if (this.mcpServices.has(serviceKey)) {
            logger.warn(
                "MCPManager",
                `MCP service '${serviceKey}' is already running`
            );
            return this.mcpServices.get(serviceKey);
        }

        const env = {};
        const workingDir = this.getWorkingDirectory(serviceKey);

        if (config["auth"] !== null) {
            let authScriptPath = config["auth"]["script"];

            const staticFiles = config["auth"]["static_files"] || [];
            const dynamicFiles = config["auth"]["dynamic_files"] || [];

            for (const staticFile of staticFiles) {
                const staticFilePath = getMCPResourcePath(
                    path.join(serviceKey, `${staticFile}.json`)
                );
                env[staticFile] = staticFilePath;
                logger.debug(
                    "MCPManager",
                    `Setting static file env var: ${staticFile}=${staticFilePath}`
                );
            }

            for (const dynamicFile of dynamicFiles) {
                const dynamicFilePath = path.join(
                    app.getPath("userData"),
                    "auth",
                    serviceKey,
                    `${dynamicFile}.json`
                );

                // Ensure the directory exists (but don't create the file)
                const dynamicDir = path.dirname(dynamicFilePath);
                if (!fs.existsSync(dynamicDir)) {
                    fs.mkdirSync(dynamicDir, { recursive: true });
                    logger.debug(
                        "MCPManager",
                        `Created directory for dynamic file: ${dynamicDir}`
                    );
                }

                env[dynamicFile] = dynamicFilePath;
                logger.debug(
                    "MCPManager",
                    `Setting dynamic file env var: ${dynamicFile}=${dynamicFilePath}`
                );
            }

            logger.debug(
                "MCPManager",
                `Starting auth process for '${serviceKey}' at ${getMCPResourcePath(path.join(serviceKey, authScriptPath))} and env: ${JSON.stringify(env)}`
            );

            const authProcess = spawn(
                getMCPResourcePath(path.join(serviceKey, authScriptPath)),
                {
                    stdio: ["pipe", "pipe", "pipe"],
                    shell: true,
                    env: {
                        ...process.env,
                        ...env,
                        NODE_ENV: "production",
                    },
                }
            );

            // Capture stdout and stderr for debugging
            let stdoutBuffer = "";
            let stderrBuffer = "";

            authProcess.stdout.on("data", (data) => {
                const output = data.toString();
                stdoutBuffer += output;
                logger.debug(
                    "MCPManager",
                    `Auth stdout for '${serviceKey}': ${output.trim()}`
                );
            });

            authProcess.stderr.on("data", (data) => {
                const output = data.toString();
                stderrBuffer += output;
                logger.error(
                    "MCPManager",
                    `Auth stderr for '${serviceKey}': ${output.trim()}`
                );
            });

            await new Promise((resolve, reject) => {
                authProcess.on("exit", (code) => {
                    if (code === 0) {
                        logger.debug(
                            "MCPManager",
                            `Authentication completed successfully for '${serviceKey}'`
                        );
                        resolve();
                    } else {
                        const error = new Error(
                            `Authentication failed for '${serviceKey}' with exit code ${code}. ` +
                                `Stdout: ${stdoutBuffer.trim() || "No stdout"}. ` +
                                `Stderr: ${stderrBuffer.trim() || "No stderr"}`
                        );
                        logger.error("MCPManager", error.message);
                        reject(error);
                    }
                });

                authProcess.on("error", (error) => {
                    logger.error(
                        "MCPManager",
                        `Authentication process error for '${serviceKey}': ${error.message}`
                    );
                    reject(error);
                });
            });
        }

        const port = await getPort({
            port: portNumbers(49152, 65535),
            exclude: Array.from(this.allocatedPorts),
        });

        this.allocatedPorts.add(port);

        const commandConfig = generateMCPCommand(config, port);
        const spawnCommand = commandConfig.command;
        const spawnArgs = commandConfig.args || [];
        const commandEnv = commandConfig.env || {};

        logger.debug(
            "MCPManager",
            `Starting MCP service '${serviceKey}' on port ${port}: ${[spawnCommand, ...spawnArgs].join(" ")} in ${workingDir}`
        );

        const mcpProcess = spawn(spawnCommand, spawnArgs, {
            cwd: workingDir,
            stdio: ["pipe", "pipe", "pipe"],
            shell: false,
            env: {
                ...process.env,
                ...env,
                ...commandEnv,
                NODE_ENV: "production",
            },
        });

        const serviceInfo = {
            process: mcpProcess,
            config: config,
            url: `http://localhost:${port}/mcp`,
            ready: false, // Will be set to true after health check passes
            startTime: Date.now(),
            port,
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

        // Handle stdout logs
        mcpProcess.stdout.on("data", (data) => {
            const output = data.toString().trim();
            if (output) {
                logger.debug("MCP", `[${serviceKey}] ${output}`);
            }
        });

        // Handle stderr logs
        mcpProcess.stderr.on("data", (data) => {
            const output = data.toString().trim();
            if (output) {
                logger.debug("MCP", `[${serviceKey}] ${output}`);
            }
        });

        // Handle process errors
        mcpProcess.on("error", (error) => {
            logger.debug(
                "MCP",
                `Service '${serviceKey}' process error: ${error.message}`
            );
            this.mcpServices.delete(serviceKey);
        });

        // Handle process exit
        mcpProcess.on("exit", (code, signal) => {
            if (code !== null) {
                if (code === 0) {
                    logger.debug(
                        "MCP",
                        `Service '${serviceKey}' exited normally (code ${code})`
                    );
                } else {
                    logger.error(
                        "MCP",
                        `Service '${serviceKey}' exited with code ${code}`
                    );
                }
            } else if (signal) {
                logger.debug(
                    "MCP",
                    `Service '${serviceKey}' terminated by signal ${signal}`
                );
            }

            // Clean up the service from our tracking
            this.mcpServices.delete(serviceKey);
        });

        // Handle unexpected process close
        mcpProcess.on("close", (code, signal) => {
            logger.debug(
                "MCP",
                `Service '${serviceKey}' closed (code: ${code}, signal: ${signal})`
            );
        });
    }

    /**
     * Stop all MCP services
     */
    async stopMCPServices() {
        if (this.mcpServices.size === 0) {
            return;
        }

        logger.debug(
            "MCPManager",
            `Stopping ${this.mcpServices.size} MCP service(s)...`
        );

        const stopPromises = Array.from(this.mcpServices.entries()).map(
            async ([serviceKey]) => {
                await this.stopMCPService(serviceKey);
            }
        );

        await Promise.all(stopPromises);
        this.mcpServices.clear();
        this.allocatedPorts.clear();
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

        if (serviceInfo.port) {
            this.allocatedPorts.delete(serviceInfo.port);
        }

        logger.debug("MCP", `Service '${serviceKey}' stopped`);
    }
}

let mcpManagerService = null;

/**
 * @description Gets or creates the MCP manager service instance.
 * @returns {MCPManagerService} The MCP manager service instance.
 */
async function getMCPManagerService() {
    if (!mcpManagerService) {
        logger.debug("MCPManager", "Initializing MCP manager service");
        mcpManagerService = new MCPManagerService();
        await mcpManagerService.initialize();
        logger.success("MCPManager", "MCP manager service ready");
    }
    return mcpManagerService;
}

module.exports = { getMCPManagerService };
