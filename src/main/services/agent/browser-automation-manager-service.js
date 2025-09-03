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
        logger.info("BrowserAutomationManagerService", "Initialized");
        logger.info(this.handleGetContext());
    }

    /**
     * @description Handle browser automation requests from the agent
     * @param {Object} data - Request data containing action and payload
     * @returns {Promise<Object>} Response object with status and data
     */
    async handleRequest(data) {
        try {
            const { action } = data;

            // Handle different browser actions
            switch (action) {
                case "get":
                    return await this.handleGetContext();

                case "save":
                    return await this.handleSaveContext(data.data || {});

                case "live_url":
                    return await this.handleLiveUrl(data.data || {});

                default:
                    throw new Error(`Unknown browser action: ${action}`);
            }
        } catch (error) {
            logger.error(
                "BrowserAutomationManagerService",
                `Error handling request: ${error.message}`
            );
            return {
                status: "error",
                error: error.message,
            };
        }
    }

    /**
     * @description Handle get context ID request
     * @returns {Promise<Object>} Response object
     */
    async handleGetContext() {
        const credentialsService = getCredentialsService();

        const contextId = await credentialsService.getCredentials(
            this.contextKey
        );
        logger.info(
            "BrowserAutomationManagerService",
            `Retrieved context ID: ${contextId}`
        );

        return {
            status: "success",
            data: {
                context_id: contextId,
            },
        };
    }

    /**
     * @description Handle save context ID request
     * @param {Object} data - Request data
     * @returns {Promise<Object>} Response object
     */
    async handleSaveContext(data) {
        const credentialsService = getCredentialsService();
        const { context_id } = data;

        if (!context_id) {
            throw new Error("context_id is required for save action");
        }

        await credentialsService.setCredentials(this.contextKey, context_id);
        logger.info(
            "BrowserAutomationManagerService",
            `Saved context ID: ${context_id}`
        );

        return {
            status: "success",
            data: {
                context_id: context_id,
            },
        };
    }

    /**
     * @description Handle live URL request
     * @param {Object} data - Request data
     * @returns {Promise<Object>} Response object
     */
    async handleLiveUrl(data) {
        const { live_url } = data;

        if (!live_url) {
            throw new Error("live_url is required for live_url action");
        }

        await this.openLiveView(live_url);
        logger.info(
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
                logger.info(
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

            logger.info(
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
