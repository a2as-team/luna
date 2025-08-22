const { clipboard } = require("electron");
const { logger } = require("../../utils");

/**
 * @class AutomationService
 * @description Service for handling text automation using nut.js
 * Provides text capture, replacement, and generation functionality
 */
class AutomationService {
    /**
     * @description Creates an instance of AutomationService.
     */
    constructor() {
        this.isAutomating = false;
        this.nutjs = null;
        this.selectionState = null;
        this.originalWindow = null;
    }

    /**
     * @description Load and configure nut.js library
     * @returns {Promise<Object>} The nut.js library instance
     */
    async loadNutJs() {
        if (!this.nutjs) {
            try {
                const nutjs = require("@nut-tree-fork/nut-js");
                this.nutjs = nutjs;

                if (nutjs) {
                    nutjs.screen.config.confidence = 0.8;
                    nutjs.keyboard.config.autoDelayMs = 0;
                }
            } catch (error) {
                logger.error("AutomationService", `Failed to load nut.js: ${error.message}`);
                throw error;
            }
        }
        return this.nutjs;
    }

    /**
     * @description Replace selected text with new content
     * @param {string} newText - The text to replace the selection with
     * @returns {Promise<Object>} Success status and error message if applicable
     */
    async replaceSelectedText(newText) {
        if (this.isAutomating) {
            return { success: false, error: "Automation already in progress" };
        }

        try {
            this.isAutomating = true;
            await this.restoreOriginalWindow();

            const { keyboard, Key } = await this.loadNutJs();
            await this.ensureCleanKeyboardState(keyboard, Key);
            await keyboard.type(newText);
            await this.ensureCleanKeyboardState(keyboard, Key);
            this.clearSelectionState();

            return { success: true };
        } catch (error) {
            return {
                success: false,
                error: error?.message || "Automation error",
            };
        } finally {
            this.isAutomating = false;
        }
    }

    /**
     * @description Generate content after the selected text
     * @param {string} generatedText - The text to append after the selection
     * @returns {Promise<Object>} Success status and error message if applicable
     */
    async generateAfterText(generatedText) {
        if (this.isAutomating) {
            return { success: false, error: "Automation already in progress" };
        }

        try {
            this.isAutomating = true;
            await this.restoreOriginalWindow();

            const { keyboard, Key } = await this.loadNutJs();
            await this.ensureCleanKeyboardState(keyboard, Key);

            await keyboard.pressKey(Key.Right);
            await keyboard.releaseKey(Key.Right);

            await keyboard.pressKey(Key.LeftShift, Key.Enter);
            await keyboard.releaseKey(Key.LeftShift, Key.Enter);
            await keyboard.pressKey(Key.LeftShift, Key.Enter);
            await keyboard.releaseKey(Key.LeftShift, Key.Enter);

            await keyboard.type(generatedText);
            await this.ensureCleanKeyboardState(keyboard, Key);
            this.clearSelectionState();

            return { success: true };
        } catch (error) {
            return {
                success: false,
                error: error?.message || "Automation error",
            };
        } finally {
            this.isAutomating = false;
        }
    }

    /**
     * @description Capture the currently active window for later restoration
     */
    async captureOriginalWindow() {
        try {
            const { getActiveWindow } = await this.loadNutJs();
            this.originalWindow = await getActiveWindow();
        } catch {
            this.originalWindow = null;
        }
    }

    /**
     * @description Restore focus to the originally captured window
     * @returns {Promise<boolean>} True if restoration was successful
     */
    async restoreOriginalWindow() {
        if (!this.originalWindow) {
            return false;
        }

        try {
            await this.originalWindow.focus();
            await this.delay(100);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * @description Capture selected text and coordinates for overlay positioning
     * @returns {Promise<Object>} Object containing captured text and position data
     */
    async captureSelectionWithCoordinates() {
        await this.captureOriginalWindow();
        const selectedText = await this.captureSelectedText();

        if (selectedText && selectedText.trim().length > 0) {
            this.selectionState = {
                text: selectedText,
                timestamp: Date.now(),
            };

            return {
                text: selectedText,
                coordinates: null,
            };
        }

        return {
            text: "",
            coordinates: null,
        };
    }

    /**
     * @description Clear stored selection state and window reference
     */
    clearSelectionState() {
        this.selectionState = null;
        this.originalWindow = null;
    }

    /**
     * @description Capture selected text using clipboard copy operation
     * @returns {Promise<string>} The captured text or empty string if none
     */
    async captureSelectedText() {
        const originalClipboard = clipboard.readText();
        const tempMarker = "LUNA_TEMP_MARKER_" + Date.now();
        clipboard.writeText(tempMarker);

        try {
            const { keyboard, Key } = await this.loadNutJs();
            await this.ensureCleanKeyboardState(keyboard, Key);

            const isMac = process.platform === "darwin";

            if (isMac) {
                await keyboard.pressKey(Key.LeftCmd, Key.C);
                await keyboard.releaseKey(Key.LeftCmd, Key.C);
            } else {
                await keyboard.pressKey(Key.LeftControl, Key.C);
                await keyboard.releaseKey(Key.LeftControl, Key.C);
            }

            await this.ensureCleanKeyboardState(keyboard, Key);
        } catch (error) {
            try {
                const { keyboard, Key } = await this.loadNutJs();
                await this.ensureCleanKeyboardState(keyboard, Key);
            } catch {
                // Silent cleanup failure
            }
            clipboard.writeText(originalClipboard);
            throw error;
        }

        const copiedText = clipboard.readText();
        const actuallyGotText =
            copiedText !== tempMarker && copiedText.trim().length > 0;
        clipboard.writeText(originalClipboard);

        return actuallyGotText ? copiedText : "";
    }

    /**
     * @description Ensure keyboard is in clean state by releasing modifier keys
     * @param {Object} keyboard - The nut.js keyboard instance
     * @param {Object} Key - The nut.js Key enum
     */
    async ensureCleanKeyboardState(keyboard, Key) {
        try {
            const relevantKeys = [
                Key.LeftControl,
                Key.RightControl,
                Key.LeftShift,
                Key.RightShift,
                Key.LeftCmd,
                Key.RightCmd,
            ];

            for (const key of relevantKeys) {
                try {
                    await keyboard.releaseKey(key);
                } catch {
                    // Ignore individual release errors
                }
            }
        } catch {
            // Silent cleanup failure
        }
    }

    /**
     * @description Create a delay for timing control
     * @param {number} ms - Milliseconds to delay
     * @returns {Promise<void>}
     */
    delay(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    /**
     * @description Check if automation is currently in progress
     * @returns {boolean} True if automation is running
     */
    isAutomationInProgress() {
        return this.isAutomating;
    }

    /**
     * @description Check if nut.js automation is available
     * @returns {Promise<boolean>} True if nut.js can be loaded
     */
    async isAvailable() {
        try {
            await this.loadNutJs();
            return true;
        } catch {
            return false;
        }
    }
}

let automationService = null;

/**
 * @description Get the singleton automation service instance.
 * @returns {AutomationService} The automation service instance.
 */
function getAutomationService() {
    if (!automationService) {
        automationService = new AutomationService();
    }
    return automationService;
}

module.exports = { getAutomationService };
