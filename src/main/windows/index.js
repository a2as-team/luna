const { getMainWindow, createMainWindow } = require("./main-window");
const { getOrbWindow, createOrbWindow } = require("./orb-window");
const {
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
} = require("./overlay-window");

/**
 * @description Creates all application windows in parallel.
 * @returns {Promise<{mainWindow: Electron.BrowserWindow, orbWindow: Electron.BrowserWindow, overlayWindow: Electron.BrowserWindow}>} A promise that resolves with the created windows.
 * @throws {Error} If window creation fails.
 */
async function createWindows() {
    const mainWindow = await createMainWindow();
    const orbWindow = await createOrbWindow();
    const overlayWindow = await createOverlayWindow();

    return { mainWindow, orbWindow, overlayWindow };
}

module.exports = {
    createWindows,
    getMainWindow,
    getOrbWindow,
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
};
