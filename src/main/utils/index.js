/**
 * Utils Index - Centralized exports for all utility functions
 * This file provides clean imports for all utility modules
 */

const { getAsset, getKey } = require("./get-assets");
const { getScreenSources, getPrimaryScreenSource } = require("./desktop-capturer");
const logger = require("./logger");

// Re-export all utilities for clean imports
module.exports = {
    // Asset utilities
    getAsset,
    getKey,

    // Desktop capture utilities
    getScreenSources,
    getPrimaryScreenSource,

    // Logging
    logger,
};
