/**
 * MCP Loader Utility
 * Handles parsing MCP server configurations and generating appropriate supergateway commands
 */
const os = require("os");
const path = require("path");
const fs = require("fs");
const Module = require("module");
const { app } = require("electron");

let supergatewayEntryPoint = null;

function getRuntimeRequire() {
    // IMPORTANT:
    // With Electron Forge's webpack plugin, external/runtime deps live under
    // `<app.asar>/.webpack/main/node_modules`, not `<app.asar>/node_modules`.
    // Creating a require() rooted at app.asar/package.json breaks resolution.
    // Root the resolver at the *actual bundled entrypoint* instead.
    return Module.createRequire(__filename);
}

function resolveSupergatewayEntryPoint() {
    if (supergatewayEntryPoint) {
        return supergatewayEntryPoint;
    }

    let resolvedPath;
    const runtimeRequire = getRuntimeRequire();

    // 1) Preferred: resolve from node_modules (works in dev + if packaged node_modules are shipped)
    try {
        resolvedPath = runtimeRequire.resolve("supergateway/dist/index.js");
    } catch {
        resolvedPath = null;
    }

    // 2) Fallback: use the bundled supergateway artifact shipped in extraResources (assets)
    if (!resolvedPath) {
        const candidatePaths = [];

        if (app?.isPackaged) {
            candidatePaths.push(
                path.join(
                    process.resourcesPath,
                    "assets",
                    "supergateway",
                    "index.js"
                )
            );
        }

        // Dev (Forge webpack): .webpack/x64/main -> project root
        candidatePaths.push(
            path.resolve(
                __dirname,
                "..",
                "..",
                "..",
                "assets",
                "supergateway",
                "index.js"
            )
        );

        resolvedPath =
            candidatePaths.find((candidate) => fs.existsSync(candidate)) ||
            null;
    }

    if (!resolvedPath) {
        throw new Error(
            "Failed to resolve supergateway entry point. Ensure the dependency is installed (or run `npm run build:supergateway` before packaging)."
        );
    }

    // NOTE: When spawning `process.execPath` from a packaged Electron app,
    // paths inside app.asar are still readable. Native modules are unpacked
    // by the auto-unpack-natives plugin when needed.

    if (!fs.existsSync(resolvedPath)) {
        throw new Error(
            `Resolved supergateway entry point does not exist at ${resolvedPath}`
        );
    }

    supergatewayEntryPoint = path.normalize(resolvedPath);

    return supergatewayEntryPoint;
}

function quoteIfNeeded(value) {
    if (
        !/[\s"]/.test(value) ||
        (value.startsWith('"') && value.endsWith('"'))
    ) {
        return value;
    }

    const escapedValue = value.replace(/"/g, '\\"');
    return `"${escapedValue}"`;
}
/**
 * Generate the original command string from MCP config
 * @param {Object} config - MCP server configuration
 * @returns {string} - Command string for stdio parameter
 */
function resolvePackageBinary(packageName) {
    const runtimeRequire = getRuntimeRequire();

    let packageJsonPath;
    try {
        packageJsonPath = runtimeRequire.resolve(`${packageName}/package.json`);
    } catch (error) {
        throw new Error(
            `Failed to resolve package '${packageName}' defined in MCP configuration: ${error.message}`
        );
    }

    const packageDir = path.dirname(packageJsonPath);
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));

    let binEntry = packageJson.bin;
    let executableRelative = null;

    if (typeof binEntry === "string") {
        executableRelative = binEntry;
    } else if (binEntry && typeof binEntry === "object") {
        executableRelative =
            binEntry[packageName] ||
            (packageJson.name && binEntry[packageJson.name]) ||
            Object.values(binEntry)[0];
    }

    if (!executableRelative) {
        throw new Error(
            `Package '${packageName}' does not expose a CLI binary. Please specify an explicit command in the MCP configuration.`
        );
    }

    const executablePath = path.resolve(packageDir, executableRelative);

    if (!fs.existsSync(executablePath)) {
        throw new Error(
            `Resolved binary for '${packageName}' does not exist at ${executablePath}`
        );
    }

    return executablePath;
}

function normalizeCommandForRuntime(command, args) {
    if (typeof command !== "string") {
        return { command, args };
    }

    if (command !== "npx") {
        return { command, args };
    }

    const filteredArgs = (args || []).filter(
        (arg) => arg !== "-y" && arg !== "--yes"
    );

    const packageIndex = filteredArgs.findIndex((arg) => !arg.startsWith("-"));
    if (packageIndex === -1) {
        return { command, args };
    }

    const packageName = filteredArgs[packageIndex];
    const packageArgs = filteredArgs.slice(packageIndex + 1);

    // In packaged builds using Forge's webpack plugin, `node_modules` is not laid out
    // like a normal Node app. So resolving `<pkg>/package.json` will fail.
    // For the filesystem MCP, ship a single bundled script under extraResources and
    // run that instead.
    if (
        app?.isPackaged &&
        packageName === "@modelcontextprotocol/server-filesystem"
    ) {
        const bundledFilesystemServerPath = path.join(
            process.resourcesPath,
            "assets",
            "servers",
            "filesystem",
            "mcp-server-filesystem.mjs"
        );

        if (!fs.existsSync(bundledFilesystemServerPath)) {
            throw new Error(
                "Filesystem MCP server bundle missing. Run `npm run build:mcp-filesystem` before packaging."
            );
        }

        return {
            command: process.execPath,
            args: [bundledFilesystemServerPath, ...packageArgs],
        };
    }

    const executablePath = resolvePackageBinary(packageName);

    const normalizedArgs = [];

    normalizedArgs.push(executablePath, ...packageArgs);

    return {
        command: process.execPath,
        args: normalizedArgs,
    };
}

function generateOriginalCommand(config) {
    let { command, args = [] } = config;

    ({ command, args } = normalizeCommandForRuntime(command, args));

    if (command === undefined || command === null) {
        throw new Error("MCP configuration is missing a command entry");
    }

    if (typeof command !== "string") {
        command = String(command);
    }

    const isWindows = os.platform() === "win32";

    if (!isWindows && !command.startsWith("./") && !path.isAbsolute(command)) {
        command = "./" + command;
    }

    const formattedCommand = quoteIfNeeded(command);
    const formattedArgs = args.map((arg) => {
        if (arg === undefined || arg === null) {
            return "";
        }

        const normalizedArg = typeof arg === "string" ? arg : String(arg);
        return quoteIfNeeded(normalizedArg);
    });

    return [formattedCommand, ...formattedArgs].join(" ");
}

/**
 * Generate MCP command with supergateway wrapper for STDIO servers
 * @param {Object} mcpConfig - MCP server configuration
 * @param {number} port - Port number to expose the service on
 * @returns {Object} - { command, args } ready for spawn()
 */
function generateMCPCommand(mcpConfig, port) {
    const serverType = mcpConfig["type"];

    switch (serverType) {
        case "stdio":
            return generateSTDIOCommand(mcpConfig, port);

        case "http":
            throw new Error("SSE MCP servers are not yet supported");

        case "sse":
            throw new Error("SSE MCP servers are not yet supported");

        default:
            throw new Error(`Unknown MCP server type: ${serverType}`);
    }
}

/**
 * Generate supergateway command for STDIO MCP servers
 * @param {Object} mcpConfig - MCP server configuration
 * @param {number} port - Port number to expose the service on
 * @returns {Object} - { command, args } ready for spawn()
 */
function generateSTDIOCommand(mcpConfig, port) {
    const originalCommand = generateOriginalCommand(mcpConfig);
    const supergatewayEntry = resolveSupergatewayEntryPoint();
    const gatewayArgs = [];

    gatewayArgs.push(
        supergatewayEntry,
        "--port",
        port.toString(),
        "--stdio",
        originalCommand,
        "--outputTransport",
        "streamableHTTP"
    );

    return {
        command: process.execPath,
        args: gatewayArgs,
        env: {
            ...process.env,
            ELECTRON_RUN_AS_NODE: "1",
        },
    };
}

module.exports = {
    generateMCPCommand,
};
