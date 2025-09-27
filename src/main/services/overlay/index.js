const { getHotkeyManager } = require("./hotkey-manager");
const { getAutomationService } = require("./automation-service");
const { showOverlay } = require("../../windows");
const { logger } = require("../../utils");

/**
 * @class OverlayService
 * @description Service for managing text overlay functionality and hotkeys
 */
class OverlayService {
    /**
     * @description Creates an instance of OverlayService.
     */
    constructor() {
        this.hotkeyManager = getHotkeyManager();
        this.automationService = getAutomationService();
        this.healthCheckInterval = null;
    }

    /**
     * @description Initialize the overlay service and register hotkeys
     */
    async initialize() {
        const success = this.hotkeyManager.register(
            "CmdOrCtrl+Shift+L",
            async () => {
                try {
                    const selectionData =
                        await this.automationService.captureSelectionWithCoordinates();

                    if (
                        selectionData.text &&
                        selectionData.text.trim().length > 0
                    ) {
                        showOverlay({
                            text: selectionData.text,
                            position: null,
                        });
                    }

                } catch {
                    // Silent error handling
                }
            }
        );

        if (!success) {
            logger.error("OverlayService", "Failed to register overlay hotkey CmdOrCtrl+Shift+L");
        }

        this.startHealthCheck();
    }

    /**
     * @description Start health check monitoring for hotkey registration
     */
    startHealthCheck() {
        this.healthCheckInterval = setInterval(() => {
            const status = this.hotkeyManager.checkAllRegistrations();
            const allRegistered = Object.values(status).every(Boolean);

            if (!allRegistered) {
                this.reRegisterHotkeys();
            }
        }, 10000);
    }

    /**
     * @description Stop health check monitoring
     */
    stopHealthCheck() {
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
            this.healthCheckInterval = null;
        }
    }

    /**
     * @description Destroy the overlay service and clean up resources
     */
    destroy() {
        this.stopHealthCheck();
        this.hotkeyManager.unregisterAll();
    }

    /**
     * @description Check the status of registered hotkeys
     * @returns {Object} Object mapping shortcuts to their registration status
     */
    checkHotkeyStatus() {
        return this.hotkeyManager.checkAllRegistrations();
    }

    /**
     * @description Re-register all hotkeys (used during health check recovery)
     */
    reRegisterHotkeys() {
        this.hotkeyManager.unregisterAll();

        const success = this.hotkeyManager.register(
            "CmdOrCtrl+Shift+L",
            async () => {
                try {
                    const selectionData =
                        await this.automationService.captureSelectionWithCoordinates();

                    if (
                        selectionData.text &&
                        selectionData.text.trim().length > 0
                    ) {
                        showOverlay({
                            text: selectionData.text,
                            position: null,
                        });
                    }
                } catch {
                    // Silent error handling
                }
            }
        );

        if (!success) {
            logger.error("OverlayService", "Failed to re-register overlay hotkey CmdOrCtrl+Shift+L");
        }
    }
}

let overlayService = null;

/**
 * @description Get the singleton overlay service instance.
 * @returns {OverlayService} The overlay service instance.
 */
async function getOverlayService() {
    if (!overlayService) {
        overlayService = new OverlayService();
        await overlayService.initialize();
    }
    return overlayService;
}

module.exports = { getOverlayService };
