const { BrowserWindow } = require("electron");
const { getCredentialsService } = require("../user/credentials-service");
const { logger } = require("../../utils");

let browserAutomationManagerService = null;
let liveViewWindow = null;

/**
 * @class BrowserAutomationManagerService
 * @description Manages browser automation context and live view functionality
 */
class BrowserAutomationManagerService {
    constructor() {
        this.contextKey = "browser-context-id";
    }

    /**
     * @description Initialize the browser automation manager service
     */
    async initialize() {
        logger.debug("BrowserAutomationManagerService", "Initialized");
    }

    /**
     * @description Get browser automation context
     * @returns {Promise<Object>} Response object with context ID
     */
    async getContext() {
        try {
            const credentialsService = getCredentialsService();

            const contextId = await credentialsService.getCredentials(
                this.contextKey
            );

            logger.debug(
                "BrowserAutomationManagerService",
                `Retrieved context ID: ${contextId}`
            );

            return {
                status: "success",
                data: {
                    context_id: contextId,
                },
            };
        } catch (error) {
            logger.error(
                "BrowserAutomationManagerService",
                `Error getting context: ${error.message}`
            );
            return {
                status: "error",
                error: error.message,
            };
        }
    }

    /**
     * @description Save browser automation context
     * @param {Object} requestData - Request data containing context_id
     * @returns {Promise<Object>} Response object
     */
    async saveContext(requestData) {
        try {
            const credentialsService = getCredentialsService();
            const { context_id } = requestData;

            if (!context_id) {
                throw new Error("context_id is required for save action");
            }

            await credentialsService.setCredentials(
                this.contextKey,
                context_id
            );
            logger.debug(
                "BrowserAutomationManagerService",
                `Saved context ID: ${context_id}`
            );

            return {
                status: "success",
                data: {
                    context_id: context_id,
                },
            };
        } catch (error) {
            logger.error(
                "BrowserAutomationManagerService",
                `Error saving context: ${error.message}`
            );
            return {
                status: "error",
                error: error.message,
            };
        }
    }

    /**
     * @description Open live URL for browser automation
     * @param {Object} requestData - Request data containing live_url
     * @returns {Promise<Object>} Response object
     */
    async openLiveUrl(requestData) {
        try {
            const { live_url } = requestData;

            if (!live_url) {
                throw new Error("live_url is required for live_url action");
            }

            await this.openLiveView(live_url);
            logger.debug(
                "BrowserAutomationManagerService",
                `Opened live view: ${live_url}`
            );

            return {
                status: "success",
                data: {
                    live_url: live_url,
                    window_opened: true,
                },
            };
        } catch (error) {
            logger.error(
                "BrowserAutomationManagerService",
                `Error opening live URL: ${error.message}`
            );
            return {
                status: "error",
                error: error.message,
            };
        }
    }

    /**
     * @description Handle task stopped action by closing any active live view window
     * @returns {Promise<Object>} Response object indicating the live view state
     */
    async handleTaskStopped() {
        const wasOpen = this.isLiveViewOpen();

        if (wasOpen) {
            logger.debug(
                "BrowserAutomationManagerService",
                "Task stopped - closing live view window"
            );
        }

        this.closeLiveView();

        return {
            status: "success",
            data: {
                window_closed: wasOpen,
            },
        };
    }

    /**
     * @description Open a new window to display the browser automation live view
     * @param {string} url - The live view URL to open
     * @returns {Promise<void>}
     */
    async openLiveView(url) {
        try {
            // Close existing live view window if it exists
            if (liveViewWindow && !liveViewWindow.isDestroyed()) {
                liveViewWindow.close();
                liveViewWindow = null;
            }

            // Always create a fresh browser window for live view
            liveViewWindow = new BrowserWindow({
                width: 1200,
                height: 800,
                title: "Luna AI - Browser Automation Live View",
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true,
                    webSecurity: true,
                },
                show: false,
            });

            // Set up event listeners immediately after creating window
            liveViewWindow.once("ready-to-show", () => {
                if (liveViewWindow && !liveViewWindow.isDestroyed()) {
                    liveViewWindow.show();
                    liveViewWindow.focus();
                }
            });

            // Handle window closed
            liveViewWindow.on("closed", () => {
                liveViewWindow = null;
                logger.debug(
                    "BrowserAutomationManagerService",
                    "Live view window closed"
                );
            });

            // Handle any load failures
            liveViewWindow.webContents.on(
                "did-fail-load",
                (event, errorCode, errorDescription) => {
                    logger.error(
                        "BrowserAutomationManagerService",
                        `Failed to load URL: ${errorDescription} (${errorCode})`
                    );
                }
            );

            await liveViewWindow.loadURL(url);

            logger.debug(
                "BrowserAutomationManagerService",
                `Live view window created for URL: ${url}`
            );
        } catch (error) {
            logger.error(
                "BrowserAutomationManagerService",
                `Failed to open live view: ${error.message}`
            );
            // Ensure cleanup if something went wrong
            if (liveViewWindow && !liveViewWindow.isDestroyed()) {
                liveViewWindow.close();
            }
            liveViewWindow = null;
            throw error;
        }
    }

    /**
     * @description Close the live view window if open
     */
    closeLiveView() {
        if (liveViewWindow && !liveViewWindow.isDestroyed()) {
            liveViewWindow.close();
        }
        liveViewWindow = null;
    }

    /**
     * @description Get the current context ID
     * @returns {Promise<string|null>} The stored context ID or null
     */
    async getContextId() {
        const credentialsService = getCredentialsService();
        return await credentialsService.getCredentials(this.contextKey);
    }

    /**
     * @description Check if live view window is currently open
     * @returns {boolean} True if live view window exists and is not destroyed
     */
    isLiveViewOpen() {
        return liveViewWindow && !liveViewWindow.isDestroyed();
    }
}

/**
 * @description Get the singleton browser automation manager service instance
 * @returns {Promise<BrowserAutomationManagerService>} The browser automation manager service instance
 */
async function getBrowserAutomationManagerService() {
    if (!browserAutomationManagerService) {
        browserAutomationManagerService = new BrowserAutomationManagerService();
        await browserAutomationManagerService.initialize();
    }
    return browserAutomationManagerService;
}

module.exports = { getBrowserAutomationManagerService };
