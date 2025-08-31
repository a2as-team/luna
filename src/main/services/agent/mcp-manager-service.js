const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { app } = require("electron");
const { logger, generateMCPCommand } = require("../../utils");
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

            logger.info("SSE event (final):", json);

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
                    logger.info(
                        "MCPManager",
                        `Using user-configured working directory: ${userWorkingDir}`
                    );
                    return userWorkingDir;
                }
            } catch {
                logger.info(
                    "MCPManager",
                    "No MCP working directory configured, using home directory"
                );
            }

            const homeDir = os.homedir();
            logger.info(
                "MCPManager",
                `Using home directory as working directory: ${homeDir}`
            );
            return homeDir;
        }

        // For all other MCP services, use the service-specific directory
        const serviceDir = path.join(
            app.getAppPath(),
            "assets",
            "servers",
            serviceKey
        );
        logger.info(
            "MCPManager",
            `Using service directory as working directory: ${serviceDir}`
        );
        return serviceDir;
    }

    /**
     * Start all configured MCP services
     */
    async startMCPServices() {
        const configPath = path.join(
            app.getAppPath(),
            "assets",
            "servers",
            "mcp.json"
        );

        const mcpConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
        const services = Object.entries(mcpConfig.mcpServers);

        for (const [serviceKey, config] of services) {
            await this.startMCPService(serviceKey, config);
        }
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
                const staticFilePath = path.join(
                    app.getAppPath(),
                    "assets",
                    "servers",
                    serviceKey,
                    `${staticFile}.json`
                );
                env[staticFile] = staticFilePath;
                logger.info(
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

                // Ensure the directory exists
                const dynamicDir = path.dirname(dynamicFilePath);
                if (!fs.existsSync(dynamicDir)) {
                    fs.mkdirSync(dynamicDir, { recursive: true });
                    logger.info(
                        "MCPManager",
                        `Created directory for dynamic file: ${dynamicDir}`
                    );
                }

                // Create empty JSON file if it doesn't exist
                if (!fs.existsSync(dynamicFilePath)) {
                    fs.writeFileSync(dynamicFilePath, "{}", "utf8");
                    logger.info(
                        "MCPManager",
                        `Created empty dynamic file: ${dynamicFilePath}`
                    );
                }

                env[dynamicFile] = dynamicFilePath;
                logger.info(
                    "MCPManager",
                    `Setting dynamic file env var: ${dynamicFile}=${dynamicFilePath}`
                );
            }

            logger.info(
                "MCPManager",
                `Starting auth process for '${serviceKey}' at ${path.join(app.getAppPath(), "assets/servers", authScriptPath)} and env: ${JSON.stringify(env)}`
            );

            const authProcess = spawn(
                path.join(
                    app.getAppPath(),
                    "assets/servers",
                    serviceKey,
                    authScriptPath
                ),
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
                logger.info(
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
                        logger.info(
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

        const command = generateMCPCommand(config, port);

        logger.info(
            "MCPManager",
            `Starting MCP service '${serviceKey}' on port ${port}: ${command} in ${workingDir}`
        );

        const mcpProcess = spawn(command, {
            cwd: workingDir,
            stdio: ["pipe", "pipe", "pipe"],
            shell: true,
            env: {
                ...process.env,
                ...env,
                NODE_ENV: "production",
            },
        });

        const serviceInfo = {
            process: mcpProcess,
            config: config,
            url: `http://localhost:${port}/mcp`,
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

        logger.info("MCP", `Service '${serviceKey}' stopped`);
    }
}

let mcpManagerService = null;

/**
 * @description Gets or creates the MCP manager service instance.
 * @returns {MCPManagerService} The MCP manager service instance.
 */
async function getMCPManagerService() {
    if (!mcpManagerService) {
        mcpManagerService = new MCPManagerService();
        await mcpManagerService.initialize();
    }
    return mcpManagerService;
}

module.exports = { getMCPManagerService };
