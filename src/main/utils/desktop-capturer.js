/**
 * Desktop capturer utilities using Electron's desktopCapturer API
 * Provides simple functions for screen capture functionality
 */

const { desktopCapturer } = require("electron");
const logger = require("./logger");

/**
 * Get available screen sources
 * @returns {Promise<Array>} Array of screen sources
 */
async function getScreenSources() {
    try {
        const inputSources = await desktopCapturer.getSources({
            types: ["screen"],
            thumbnailSize: { width: 300, height: 200 },
        });

        const mappedSources = inputSources.map((source) => ({
            id: source.id,
            name: source.name,
            display_id: source.display_id,
            thumbnail: source.thumbnail ? source.thumbnail.toDataURL() : null,
        }));

        logger.success(
            "DesktopCapturer",
            `Successfully retrieved ${mappedSources.length} screen sources`
        );
        return mappedSources;
    } catch (error) {
        logger.error("DesktopCapturer", "Error getting screen sources:", error);
        throw error;
    }
}

/**
 * Get the primary screen source (main display)
 * @returns {Promise<Object>} Primary screen source
 */
async function getPrimaryScreenSource() {
    try {
        const sources = await getScreenSources();
        // Always select Screen 1
        let primarySource = sources.find(
            (source) => source.name === "Screen 1"
        );

        if (!primarySource) {
            // Fallback to first screen source
            primarySource = sources[0];
        }

        return primarySource;
    } catch (error) {
        logger.error("DesktopCapturer", "Error getting primary screen:", error);
        throw error;
    }
}

module.exports = {
    getScreenSources,
    getPrimaryScreenSource,
};
