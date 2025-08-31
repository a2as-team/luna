/**
 * MCP Loader Utility
 * Handles parsing MCP server configurations and generating appropriate supergateway commands
 */

/**
 * Generate the original command string from MCP config
 * @param {Object} config - MCP server configuration
 * @returns {string} - Command string for stdio parameter
 */
function generateOriginalCommand(config) {
    const { command, args = [] } = config;

    // Join command and args into a single string for supergateway --stdio parameter
    return [command, ...args].join(" ");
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

    const supergatewaArgs = [
        "supergateway", // Use local patched version instead of npx
        "--port",
        port.toString(),
        "--stdio",
        '"' + originalCommand + '"',
        "--outputTransport",
        "streamableHTTP",
    ];

    if (mcpConfig.state === "stateful") {
        supergatewaArgs.push("--stateful");
    }

    return supergatewaArgs.join(" ");
}

module.exports = {
    generateMCPCommand,
};
