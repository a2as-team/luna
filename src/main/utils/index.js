/**
 * Utils Index - Centralized exports for all utility functions
 * This file provides clean imports for all utility modules
 */

const {
    getPythonExecutablePath,
    getResourcesPath,
    getMCPResourcePath,
    getWindowPath,
} = require("./get-paths");

const {
    getScreenSources,
    getPrimaryScreenSource,
} = require("./desktop-capturer");

const logger = require("./logger");
const { generateMCPCommand } = require("./mcp-loader-util");

// Re-export all utilities for clean imports
module.exports = {
    // Program path utilities
    getPythonExecutablePath,
    getResourcesPath,
    getMCPResourcePath,
    getWindowPath,

    // Desktop capture utilities
    getScreenSources,
    getPrimaryScreenSource,

    // Logging
    logger,

    // MCP utilities
    generateMCPCommand,
};
