const { BrowserWindow, screen, ipcMain, app } = require("electron");
const { logger } = require("../utils");

let overlayWindow = null;

/**
 * @description Creates the text overlay window.
 * @returns {Promise<Electron.BrowserWindow>} A promise that resolves with the created window.
 * @throws {Error} If window creation fails.
 */
function createOverlayWindow() {
    return new Promise((resolve, reject) => {
        logger.debug(
            "OverlayWindow",
            "Creating overlay BrowserWindow instance"
        );
        // Create the overlay window but don't show it yet
        overlayWindow = new BrowserWindow({
            width: 320,
            height: 155,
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

        logger.debug("OverlayWindow", "Overlay BrowserWindow created");

        // Set window level to float above all other windows
        overlayWindow.setAlwaysOnTop(true, "floating");

        overlayWindow.webContents.once("did-finish-load", () => {
            logger.success("OverlayWindow", "Overlay window finished loading");
            if (!app.isPackaged) {
                logger.debug(
                    "OverlayWindow",
                    "Opening devtools for overlay window in development"
                );
                overlayWindow.webContents.openDevTools({ mode: "detach" });
            }
            resolve(overlayWindow);
        });

        overlayWindow.webContents.on("crashed", (event, killed) => {
            console.error(
                `[OverlayWindow] Renderer process crashed. Killed: ${killed}`
            );
        });

        // Reject promise if there's an error
        overlayWindow.webContents.on(
            "did-fail-load",
            async (_, errorCode, errorDescription) => {
                const error = new Error(
                    `Failed to load overlay window: ${errorDescription} (${errorCode})`
                );
                logger.error(
                    "OverlayWindow",
                    `Overlay window failed to load: ${errorDescription} (${errorCode})`
                );
                reject(error);
            }
        );

        logger.debug(
            "OverlayWindow",
            "Loading overlay window URL via webpack entry"
        );
        // Always use webpack entry - it handles both dev and production URLs
        overlayWindow.loadURL(OVERLAY_WINDOW_WEBPACK_ENTRY);

        // Handle close event
        overlayWindow.on("closed", () => {
            logger.debug(
                "OverlayWindow",
                "Overlay window closed and reference cleared"
            );
            overlayWindow = null;
        });

        // Handle window events
        overlayWindow.on("blur", () => {
            logger.debug("OverlayWindow", "Overlay window lost focus, hiding");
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

    // Send only the text data to the renderer process (position is handled by main process)
    overlayWindow.webContents.send("show-text-overlay", {
        text,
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
