const { globalShortcut } = require("electron");
const { logger } = require("../../utils");

/**
 * @class HotkeyManager
 * @description Service for managing global keyboard shortcuts
 */
class HotkeyManager {
    /**
     * @description Creates an instance of HotkeyManager.
     */
    constructor() {
        this.registeredShortcuts = new Set();
    }

    /**
     * @description Register a global shortcut
     * @param {string} shortcut - The key combination to register
     * @param {Function} callback - The callback to execute when shortcut is pressed
     * @returns {boolean} True if registration was successful
     */
    register(shortcut, callback) {
        let success = false;

        try {
            success = globalShortcut.register(shortcut, callback);
        } catch (error) {
            logger.error(
                "HotkeyManager",
                `Error registering shortcut ${shortcut}: ${error.message}`
            );
            return false;
        }

        if (!success && globalShortcut.isRegistered(shortcut)) {
            // Shortcut was already registered from a previous run; keep it tracked without noise
            logger.debug(
                "HotkeyManager",
                `Shortcut already registered, skipping duplicate registration: ${shortcut}`
            );
            success = true;
        }

        if (success) {
            this.registeredShortcuts.add(shortcut);
        } else {
            logger.warn(
                "HotkeyManager",
                `Failed to register shortcut: ${shortcut}`
            );
        }

        return success;
    }

    /**
     * @description Unregister a global shortcut
     * @param {string} shortcut - The shortcut to unregister
     */
    unregister(shortcut) {
        globalShortcut.unregister(shortcut);
        this.registeredShortcuts.delete(shortcut);
    }

    /**
     * @description Unregister all registered shortcuts
     */
    unregisterAll() {
        this.registeredShortcuts.forEach((shortcut) => {
            globalShortcut.unregister(shortcut);
        });
        this.registeredShortcuts.clear();
    }

    /**
     * @description Check if a specific shortcut is registered
     * @param {string} shortcut - The shortcut to check
     * @returns {boolean} True if the shortcut is registered
     */
    isRegistered(shortcut) {
        return globalShortcut.isRegistered(shortcut);
    }

    /**
     * @description Check registration status of all registered shortcuts
     * @returns {Object} Object mapping shortcuts to their registration status
     */
    checkAllRegistrations() {
        const results = {};
        this.registeredShortcuts.forEach((shortcut) => {
            results[shortcut] = globalShortcut.isRegistered(shortcut);
        });
        return results;
    }
}

let hotkeyManager = null;

/**
 * @description Get the singleton hotkey manager instance.
 * @returns {HotkeyManager} The hotkey manager instance.
 */
function getHotkeyManager() {
    if (!hotkeyManager) {
        hotkeyManager = new HotkeyManager();
    }
    return hotkeyManager;
}

module.exports = { getHotkeyManager };
