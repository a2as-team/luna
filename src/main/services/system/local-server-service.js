const { EventEmitter } = require("events");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const { app } = require("electron");
const getPortModule = require("get-port");
const getPort = getPortModule.default || getPortModule;
const { portNumbers } = getPortModule;
const treeKill = require("tree-kill");

const { logger } = require("../../utils");

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT_RANGE_START = 8765;
const DEFAULT_PORT_RANGE_END = 8865;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class LocalServerService extends EventEmitter {
    constructor() {
        super();
        this.serverProcess = null;
        this.host = DEFAULT_HOST;
        this.port = null;
        this.starting = null;
        this.stopping = null;
    }

    async start() {
        if (this.serverProcess) {
            return this;
        }

        if (this.starting) {
            return this.starting;
        }

        this.starting = this._launch();
        try {
            await this.starting;
        } finally {
            this.starting = null;
        }

        return this;
    }

    async stop() {
        if (!this.serverProcess || this.stopping) {
            return;
        }

        this.stopping = new Promise((resolve) => {
            const handleExit = () => {
                this.serverProcess?.removeAllListeners();
                this.serverProcess = null;
                this.port = null;
                this.stopping = null;
                resolve();
            };

            this.serverProcess.once("exit", handleExit);
            this.serverProcess.once("close", handleExit);

            try {
                if (this.serverProcess.pid) {
                    treeKill(this.serverProcess.pid, "SIGKILL", (err) => {
                        if (err) {
                            logger.warn(
                                "LocalServerService",
                                `Failed to tree-kill process: ${err.message}`
                            );
                            // Fallback to standard kill
                            this.serverProcess?.kill();
                        }
                    });
                } else {
                    this.serverProcess.kill();
                }
            } catch (error) {
                logger.warn(
                    "LocalServerService",
                    `Failed to kill local server process: ${error.message}`
                );
                handleExit();
            }

            // Fallback timeout
            setTimeout(handleExit, 2000);
        });

        await this.stopping;
    }

    getHttpBaseUrl() {
        if (!this.port) {
            throw new Error("Local server has not started yet");
        }
        return `http://${this.host}:${this.port}`;
    }

    getWebSocketUrl() {
        const url = new URL("/ws", this.getHttpBaseUrl());
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        return url.toString();
    }

    getPort() {
        if (!this.port) {
            throw new Error("Local server port is not ready");
        }
        return this.port;
    }

    async _launch() {
        this.port = await this._allocatePort();
        const { command, args, cwd, env } = this._buildSpawnConfig();

        logger.info(
            "LocalServerService",
            `Starting bundled server via '${command} ${args.join(" ")}' on port ${this.port}`
        );

        this.serverProcess = spawn(command, args, {
            cwd,
            env: {
                ...process.env,
                ...env,
                PORT: String(this.port),
                HOST: this.host,
                PYTHONUNBUFFERED: "1",
            },
            stdio: ["ignore", "pipe", "pipe"],
        });

        this.serverProcess.stdout?.on("data", (data) => {
            logger.info("LocalServerService", data.toString().trimEnd());
        });

        this.serverProcess.stderr?.on("data", (data) => {
            logger.error("LocalServerService", data.toString().trimEnd());
        });

        this.serverProcess.once("exit", (code, signal) => {
            if (!this.stopping) {
                logger.error(
                    "LocalServerService",
                    `Local server exited unexpectedly (code=${code}, signal=${signal})`
                );
            }
            this.serverProcess = null;
            this.port = null;
        });

        await this._waitForHealth();
        logger.success(
            "LocalServerService",
            `Local server ready at ${this.getHttpBaseUrl()}`
        );
    }

    async _allocatePort() {
        const preferredPorts = portNumbers(
            DEFAULT_PORT_RANGE_START,
            DEFAULT_PORT_RANGE_END
        );
        return await getPort({ port: preferredPorts });
    }

    _buildSpawnConfig() {
        const envFilePath = this._resolveEnvFilePath();
        const baseEnv = envFilePath ? { LUNA_ENV_FILE: envFilePath } : {};

        const binaryPath = this._resolvePackagedBinary();
        if (binaryPath) {
            return {
                command: binaryPath,
                args: [],
                cwd: path.dirname(binaryPath),
                env: baseEnv,
            };
        }

        const projectRoot = process.cwd();
        const serverRoot = path.join(projectRoot, "src", "server");
        const entryPoint = path.join(serverRoot, "src", "__main__.py");
        const pythonCommand =
            process.env.LUNA_PYTHON_PATH ||
            (process.platform === "win32" ? "python" : "python3");

        return {
            command: pythonCommand,
            args: [entryPoint],
            cwd: serverRoot,
            env: baseEnv,
        };
    }

    _resolvePackagedBinary() {
        const binaryName =
            process.platform === "win32" ? "luna-server.exe" : "luna-server";
        const basePath = app.isPackaged
            ? path.join(process.resourcesPath, "server", "bin")
            : path.join(process.cwd(), "resources", "server", "bin");
        const candidatePath = path.join(basePath, binaryName);

        if (fs.existsSync(candidatePath)) {
            return candidatePath;
        }

        if (app.isPackaged) {
            logger.error(
                "LocalServerService",
                `Packaged server binary not found at ${candidatePath}. Run 'npm run build:server' before packaging.`
            );
        } else {
            logger.info(
                "LocalServerService",
                "No prebuilt server binary detected; falling back to system Python."
            );
        }
        return null;
    }

    _resolveEnvFilePath() {
        const candidates = [];

        if (app.isPackaged) {
            candidates.push(path.join(process.resourcesPath, ".env"));
            candidates.push(
                path.join(process.resourcesPath, "app.asar.unpacked", ".env")
            );
        } else {
            candidates.push(path.join(process.cwd(), ".env"));
            candidates.push(path.join(__dirname, "../../../..", ".env"));
        }

        return candidates.find((candidate) => fs.existsSync(candidate)) || null;
    }

    async _waitForHealth() {
        const maxAttempts = 40;
        const healthUrl = `${this.getHttpBaseUrl()}/health`;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                const response = await fetch(healthUrl);
                if (response.ok) {
                    return;
                }
            } catch (error) {
                logger.debug(
                    "LocalServerService",
                    `Health check attempt ${attempt}/${maxAttempts} failed: ${error.message}`
                );
            }

            await sleep(250 * attempt);
        }

        throw new Error("Timed out waiting for local server health check");
    }
}

let localServerService = null;

async function getLocalServerService() {
    if (!localServerService) {
        localServerService = new LocalServerService();
        await localServerService.start();
    }
    return localServerService;
}

function getServerInstance() {
    return localServerService;
}

module.exports = {
    LocalServerService,
    getLocalServerService,
    getServerInstance,
};
