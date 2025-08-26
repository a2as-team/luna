const { BrowserWindow, screen, app, ipcMain } = require("electron");
const { getAsset, logger } = require("../utils");

/* global OVERLAY_WINDOW_WEBPACK_ENTRY, OVERLAY_WINDOW_PRELOAD_WEBPACK_ENTRY */

let overlayWindow = null;

/**
 * @description Creates the text overlay window.
 * @returns {Promise<Electron.BrowserWindow>} A promise that resolves with the created window.
 * @throws {Error} If window creation fails.
 */
function createOverlayWindow() {
    return new Promise((resolve, reject) => {
        // Create the overlay window but don't show it yet
        overlayWindow = new BrowserWindow({
            width: 320,
            height: 280,
            frame: false,
            alwaysOnTop: true,
            skipTaskbar: true,
            transparent: true,
            resizable: false,
            show: false, // Start hidden
            webPreferences: {
                preload: OVERLAY_WINDOW_PRELOAD_WEBPACK_ENTRY,
                contextIsolation: true,
                nodeIntegration: false,
            },
        });

        // Set window level to float above all other windows
        overlayWindow.setAlwaysOnTop(true, "floating");

        // Only open DevTools in development
        if (!app.isPackaged) {
            overlayWindow.webContents.openDevTools({ mode: "detach" });
        }

        // Resolve promise when window is ready
        overlayWindow.webContents.once("did-finish-load", () => {
            resolve(overlayWindow);
        });

        // Reject promise if there's an error
        overlayWindow.webContents.on(
            "did-fail-load",
            async (_, errorCode, errorDescription) => {
                const error = new Error(
                    `Failed to load overlay window: ${errorDescription} (${errorCode})`
                );
                reject(error);
            }
        );

        // Load the overlay window
        if (!app.isPackaged) {
            // Use the webpack entry for development
            overlayWindow.loadURL(OVERLAY_WINDOW_WEBPACK_ENTRY);
        } else {
            overlayWindow.loadFile(getAsset("overlay/index.html"));
        }

        // Handle close event
        overlayWindow.on("closed", () => {
            overlayWindow = null;
        });

        // Handle window events
        overlayWindow.on("blur", () => {
            // Auto-hide when window loses focus
            hideOverlay();
        });
    });
}

/**
 * @description Shows the overlay window at the specified position with selected text.
 * @param {Object} options - Options for showing the overlay.
 * @param {string} options.text - The selected text to display.
 * @param {Object} options.position - The position to show the overlay.
 * @param {number} options.position.x - X coordinate.
 * @param {number} options.position.y - Y coordinate.
 */
function showOverlay({ text, position }) {
    if (!overlayWindow) {
        logger.error("OverlayWindow", "Overlay window not created");
        return;
    }

    const cursorPosition = position || screen.getCursorScreenPoint();

    // Find which display the cursor is on
    const currentDisplay = screen.getDisplayNearestPoint(cursorPosition);

    // Get overlay dimensions
    const overlayBounds = overlayWindow.getBounds();
    const overlayWidth = overlayBounds.width;
    const overlayHeight = overlayBounds.height;

    // Position above the cursor with some padding
    const textHeightOffset = 25;
    const horizontalOffset = overlayWidth / 2;

    let x = cursorPosition.x - horizontalOffset;
    let y = cursorPosition.y - overlayHeight - textHeightOffset;

    // Boundary checks relative to the current display's work area
    const workArea = currentDisplay.workArea;

    // Left boundary
    if (x < workArea.x) {
        x = workArea.x + 10;
    }

    // Right boundary
    if (x + overlayWidth > workArea.x + workArea.width) {
        x = workArea.x + workArea.width - overlayWidth - 10;
    }

    // Top boundary - if overlay would go above screen, show it below cursor instead
    if (y < workArea.y) {
        y = cursorPosition.y + textHeightOffset;

        // Check bottom boundary for the flipped position
        if (y + overlayHeight > workArea.y + workArea.height) {
            y = workArea.y + workArea.height - overlayHeight - 10;
        }
    }

    // Bottom boundary
    if (y + overlayHeight > workArea.y + workArea.height) {
        y = workArea.y + workArea.height - overlayHeight - 10;
    }

    logger.info("OverlayWindow", `Showing overlay at position: ${x}, ${y}`);

    // Set position and show
    overlayWindow.setPosition(x, y);
    overlayWindow.show();

    // Send the text data to the renderer process
    overlayWindow.webContents.send("show-text-overlay", {
        text,
        position: { x: cursorPosition.x, y: cursorPosition.y },
    });
}

/**
 * @description Hides the overlay window.
 */
function hideOverlay() {
    if (overlayWindow && overlayWindow.isVisible()) {
        overlayWindow.hide();
        overlayWindow.webContents.send("hide-text-overlay");
        overlayWindow.webContents.send("cleanup-text-overlay");
        logger.info("OverlayWindow", "Overlay hidden");
    }
}

/**
 * @description Gets the current overlay window instance.
 * @returns {Electron.BrowserWindow|null} The overlay window instance or null if it doesn't exist.
 */
function getOverlayWindow() {
    return overlayWindow;
}

/**
 * @description Destroys the overlay window.
 */
function destroyOverlay() {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.destroy();
        overlayWindow = null;
        logger.info("OverlayWindow", "Overlay window destroyed");
    }
}

// Set up IPC handlers for overlay management
ipcMain.handle("hide-text-overlay", () => {
    hideOverlay();
});

ipcMain.handle("show-text-overlay", (event, data) => {
    showOverlay(data);
});

module.exports = {
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
};
